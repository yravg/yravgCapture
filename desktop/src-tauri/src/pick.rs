//! Picking: UI Automation hover/click on any app, drag region, screenshot crop, overlay control.
//! One worker thread owns the UIA objects (COM) and serialises every pick message.
use crate::store::{data_dir, Rect, Target};
use serde_json::json;
use std::sync::atomic::{AtomicBool, Ordering::SeqCst};
use std::sync::mpsc::{channel, RecvTimeoutError, Sender};
use std::sync::{Mutex, OnceLock};
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize, WebviewWindow};
use tauri_plugin_global_shortcut::GlobalShortcutExt;
use uiautomation::controls::ControlType;
use uiautomation::patterns::UIValuePattern;
use uiautomation::types::Point;
use uiautomation::{UIAutomation, UIElement, UITreeWalker};
use windows::Win32::Foundation::{CloseHandle, HWND, LPARAM, LRESULT, POINT, WPARAM};
use windows::Win32::Graphics::Gdi::*;
use windows::Win32::System::Threading::*;
use windows::Win32::UI::WindowsAndMessaging::*;
use windows::core::{PCWSTR, PWSTR};

pub enum Msg {
    Start { mode: String, purpose: String },
    Click(i32, i32),
    Region(Rect), // screen coordinates
    Cancel,
}

static TX: OnceLock<Mutex<Sender<Msg>>> = OnceLock::new();
static CONTROL_PICKING: AtomicBool = AtomicBool::new(false); // the mouse hook only swallows clicks while true
static SWALLOW_L_UP: AtomicBool = AtomicBool::new(false);
static SWALLOW_R_UP: AtomicBool = AtomicBool::new(false);

pub fn send(m: Msg) {
    if let Some(tx) = TX.get() {
        let _ = tx.lock().map(|t| t.send(m));
    }
}

pub fn virtual_screen() -> Rect {
    unsafe {
        Rect {
            x: GetSystemMetrics(SM_XVIRTUALSCREEN),
            y: GetSystemMetrics(SM_YVIRTUALSCREEN),
            w: GetSystemMetrics(SM_CXVIRTUALSCREEN),
            h: GetSystemMetrics(SM_CYVIRTUALSCREEN),
        }
    }
}

// ---- low-level mouse hook (own thread + message loop) ----

unsafe extern "system" fn mouse_proc(code: i32, wp: WPARAM, lp: LPARAM) -> LRESULT {
    if code == HC_ACTION as i32 {
        let msg = wp.0 as u32;
        if CONTROL_PICKING.load(SeqCst) {
            let pt = (*(lp.0 as *const MSLLHOOKSTRUCT)).pt;
            if msg == WM_LBUTTONDOWN {
                SWALLOW_L_UP.store(true, SeqCst);
                send(Msg::Click(pt.x, pt.y));
                return LRESULT(1);
            }
            if msg == WM_RBUTTONDOWN {
                SWALLOW_R_UP.store(true, SeqCst);
                send(Msg::Cancel);
                return LRESULT(1);
            }
        }
        // the matching button-up of a swallowed press must not reach the app (right-up opens a context menu)
        if (msg == WM_LBUTTONUP && SWALLOW_L_UP.swap(false, SeqCst)) || (msg == WM_RBUTTONUP && SWALLOW_R_UP.swap(false, SeqCst)) {
            return LRESULT(1);
        }
    }
    CallNextHookEx(None, code, wp, lp)
}

fn run_hook_thread() {
    std::thread::spawn(|| unsafe {
        let _hook = SetWindowsHookExW(WH_MOUSE_LL, Some(mouse_proc), None, 0);
        let mut msg = MSG::default();
        while GetMessageW(&mut msg, None, 0, 0).as_bool() {
            let _ = TranslateMessage(&msg);
            DispatchMessageW(&msg);
        }
    });
}

// ---- process, UIA, screenshot helpers ----

fn process_info(pid: u32) -> (String, String) {
    unsafe {
        let Ok(h) = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid) else {
            return (String::new(), String::new()); // elevated or protected process
        };
        let mut buf = [0u16; 1024];
        let mut len = buf.len() as u32;
        let ok = QueryFullProcessImageNameW(h, PROCESS_NAME_WIN32, PWSTR(buf.as_mut_ptr()), &mut len).is_ok();
        let _ = CloseHandle(h);
        if !ok {
            return (String::new(), String::new());
        }
        let path = String::from_utf16_lossy(&buf[..len as usize]);
        let name = path.rsplit('\\').next().unwrap_or("").to_string();
        (name, path)
    }
}

fn cap(s: String, n: usize) -> String {
    s.chars().take(n).collect()
}

fn elem_label(e: &UIElement) -> String {
    let ty = e.get_control_type().map(|t| format!("{t:?}")).unwrap_or_default();
    let name = e.get_name().unwrap_or_default();
    if name.is_empty() { ty } else { format!("{ty} \"{}\"", cap(name, 60)) }
}

struct Uia {
    auto: UIAutomation,
    walker: UITreeWalker,
    own_pid: u32,
}

impl Uia {
    fn new() -> Option<Uia> {
        let auto = UIAutomation::new().ok()?;
        let walker = auto.get_control_view_walker().ok()?;
        Some(Uia { auto, walker, own_pid: std::process::id() })
    }

    /// Element under the cursor, never one of our own windows (overlay, composer).
    fn at(&self, x: i32, y: i32) -> Option<UIElement> {
        let e = self.auto.element_from_point(Point::new(x, y)).ok()?;
        (e.get_process_id().ok()? != self.own_pid).then_some(e)
    }

    fn rect_of(e: &UIElement) -> Option<Rect> {
        let r = e.get_bounding_rectangle().ok()?;
        let rect = Rect { x: r.get_left(), y: r.get_top(), w: r.get_width(), h: r.get_height() };
        (rect.w > 0 && rect.h > 0).then_some(rect)
    }

    fn describe(&self, e: &UIElement) -> Target {
        let (process, exe_path) = process_info(e.get_process_id().unwrap_or(0));
        let mut chain = vec![];
        let mut window_title = String::new();
        let mut cur = e.clone();
        if e.get_control_type() == Ok(ControlType::Window) {
            window_title = e.get_name().unwrap_or_default();
        }
        for _ in 0..6 {
            let Ok(p) = self.walker.get_parent(&cur) else { break };
            if window_title.is_empty() && p.get_control_type() == Ok(ControlType::Window) {
                window_title = p.get_name().unwrap_or_default();
            }
            chain.push(elem_label(&p));
            cur = p;
        }
        chain.reverse();
        let password = e.is_password().unwrap_or(false);
        let value = if password { String::new() } else { e.get_pattern::<UIValuePattern>().and_then(|p| p.get_value()).unwrap_or_default() };
        Target {
            kind: "control".into(),
            process,
            exe_path,
            window_title,
            control_type: e.get_control_type().map(|t| format!("{t:?}")).unwrap_or_default(),
            name: cap(e.get_name().unwrap_or_default(), 200),
            automation_id: e.get_automation_id().unwrap_or_default(),
            class_name: e.get_classname().unwrap_or_default(),
            value: cap(value, 200),
            path: chain,
            rect: Self::rect_of(e).unwrap_or_default(),
            screenshot: String::new(),
        }
    }
}

/// Copies a screen rectangle (physical pixels) to a PNG. The rectangle is clamped to the virtual screen.
fn capture_png(want: &Rect, path: &std::path::Path) -> Result<Rect, String> {
    let vs = virtual_screen();
    let (x0, y0) = (want.x.max(vs.x), want.y.max(vs.y));
    let (x1, y1) = ((want.x + want.w).min(vs.x + vs.w), (want.y + want.h).min(vs.y + vs.h));
    let (w, h) = (x1 - x0, y1 - y0);
    if w <= 0 || h <= 0 {
        return Err("target is off screen".into());
    }
    let mut px = vec![0u8; (w * h * 4) as usize];
    unsafe {
        let screen = GetDC(None);
        let mem = CreateCompatibleDC(Some(screen));
        let bmp = CreateCompatibleBitmap(screen, w, h);
        let old = SelectObject(mem, bmp.into());
        let blt = BitBlt(mem, 0, 0, w, h, Some(screen), x0, y0, SRCCOPY | CAPTUREBLT);
        let mut bi = BITMAPINFO::default();
        bi.bmiHeader = BITMAPINFOHEADER {
            biSize: std::mem::size_of::<BITMAPINFOHEADER>() as u32,
            biWidth: w,
            biHeight: -h, // top-down
            biPlanes: 1,
            biBitCount: 32,
            biCompression: BI_RGB.0,
            ..Default::default()
        };
        let lines = GetDIBits(mem, bmp, 0, h as u32, Some(px.as_mut_ptr().cast()), &mut bi, DIB_RGB_COLORS);
        SelectObject(mem, old);
        let _ = DeleteObject(bmp.into());
        let _ = DeleteDC(mem);
        ReleaseDC(None, screen);
        if blt.is_err() || lines == 0 {
            return Err("screen copy failed".into());
        }
    }
    for p in px.chunks_exact_mut(4) {
        p.swap(0, 2); // BGRA -> RGBA
        p[3] = 255;
    }
    let file = std::fs::File::create(path).map_err(|e| e.to_string())?;
    let mut enc = png::Encoder::new(std::io::BufWriter::new(file), w as u32, h as u32);
    enc.set_color(png::ColorType::Rgba);
    enc.set_depth(png::BitDepth::Eight);
    enc.write_header().and_then(|mut wr| wr.write_image_data(&px)).map_err(|e| e.to_string())?;
    Ok(Rect { x: x0, y: y0, w, h })
}

// ---- overlay + routing ----

/// Shows a window above every other always-on-top window (another app's topmost panel included).
/// Toggling forces Windows to re-stack it at the top of the topmost band each time.
pub fn raise(w: &WebviewWindow, focus: bool) {
    let _ = w.show();
    let _ = w.set_always_on_top(false);
    let _ = w.set_always_on_top(true);
    if focus {
        let _ = w.set_focus();
    }
}

// The overlay draws a Cancel button here (CSS px, centred, above the taskbar; the top edge is where other
// always-on-top panels sit); Esc and right-click may not reach us.
const CANCEL_W: f64 = 120.0;
const CANCEL_H: f64 = 36.0;
const CANCEL_BOTTOM: f64 = 72.0;

/// Screen rectangle (physical px) of the overlay's Cancel button.
/// shortcut: assumes one scale factor across monitors, upgrade if mixed-DPI setups matter.
fn cancel_rect(app: &AppHandle) -> Rect {
    let k = app.get_webview_window("overlay").and_then(|o| o.scale_factor().ok()).unwrap_or(1.0);
    let vs = virtual_screen();
    let (w, h) = ((CANCEL_W * k) as i32, (CANCEL_H * k) as i32);
    Rect { x: vs.x + (vs.w - w) / 2, y: vs.y + vs.h - ((CANCEL_BOTTOM) * k) as i32 - h, w, h }
}

fn in_rect(r: &Rect, x: i32, y: i32) -> bool {
    x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h
}

fn show_overlay(app: &AppHandle, mode: &str) {
    let Some(o) = app.get_webview_window("overlay") else { return };
    let vs = virtual_screen();
    let _ = o.set_position(PhysicalPosition::new(vs.x, vs.y));
    let _ = o.set_size(PhysicalSize::new(vs.w as u32, vs.h as u32));
    let _ = o.set_ignore_cursor_events(mode != "region");
    raise(&o, false);
    let _ = o.emit("overlay-mode", mode);
}

pub fn hide_overlay(app: &AppHandle) {
    if let Some(o) = app.get_webview_window("overlay") {
        let _ = o.hide();
    }
}

fn rel(r: &Rect) -> Rect {
    let vs = virtual_screen();
    Rect { x: r.x - vs.x, y: r.y - vs.y, w: r.w, h: r.h }
}

/// Flash rectangles (screen coordinates + label) on screen for a moment.
pub fn flash(app: &AppHandle, rects: Vec<(Rect, String)>) {
    show_overlay(app, "flash");
    let payload: Vec<_> = rects.iter().map(|(r, l)| { let r = rel(r); json!({"x": r.x, "y": r.y, "w": r.w, "h": r.h, "label": l}) }).collect();
    if let Some(o) = app.get_webview_window("overlay") {
        let _ = o.emit("flash", payload);
    }
}

fn place_composer(app: &AppHandle, near: &Rect) {
    let Some(c) = app.get_webview_window("composer") else { return };
    let vs = virtual_screen();
    let size = c.outer_size().unwrap_or(PhysicalSize::new(480, 640));
    let x = (near.x + near.w + 12).min(vs.x + vs.w - size.width as i32).max(vs.x);
    let y = near.y.min(vs.y + vs.h - size.height as i32).max(vs.y);
    let _ = c.set_position(PhysicalPosition::new(x, y));
}

fn end_pick(app: &AppHandle) {
    CONTROL_PICKING.store(false, SeqCst);
    let _ = app.global_shortcut().unregister("Escape");
    hide_overlay(app);
}

fn finish(app: &AppHandle, purpose: &str, mut target: Target) {
    end_pick(app);
    std::thread::sleep(Duration::from_millis(120)); // let the overlay disappear before the screenshot
    let dir = data_dir().join("shots");
    let _ = std::fs::create_dir_all(&dir);
    let ms = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_millis()).unwrap_or(0);
    let file = dir.join(format!("pick-{ms}.png"));
    match capture_png(&target.rect, &file) {
        Ok(_) => target.screenshot = file.to_string_lossy().into_owned(),
        Err(e) => eprintln!("screenshot: {e}"),
    }
    if purpose == "new" {
        place_composer(app, &target.rect);
    }
    if let Some(c) = app.get_webview_window("composer") {
        let _ = c.emit("picked", json!({"purpose": purpose, "target": target}));
        raise(&c, true);
    }
}

fn cancel(app: &AppHandle, purpose: &str) {
    end_pick(app);
    if purpose != "new" {
        if let Some(c) = app.get_webview_window("composer") {
            raise(&c, true);
        }
    }
}

pub fn spawn(app: AppHandle) {
    let (tx, rx) = channel();
    let _ = TX.set(Mutex::new(tx));
    run_hook_thread();
    std::thread::spawn(move || {
        let Some(uia) = Uia::new() else {
            eprintln!("UI Automation unavailable");
            return;
        };
        let mut ctx: Option<(String, String)> = None; // (mode, purpose)
        let mut last = (Rect::default(), String::new());
        loop {
            match rx.recv_timeout(Duration::from_millis(33)) {
                Err(RecvTimeoutError::Disconnected) => return,
                Err(RecvTimeoutError::Timeout) => {
                    if !matches!(&ctx, Some((m, _)) if m == "control") {
                        continue;
                    }
                    let mut pt = POINT::default();
                    if unsafe { GetCursorPos(&mut pt) }.is_err() {
                        continue;
                    }
                    let over_cancel = in_rect(&cancel_rect(&app), pt.x, pt.y);
                    let hit = uia.at(pt.x, pt.y).filter(|_| !over_cancel).and_then(|e| Uia::rect_of(&e).map(|r| (r, elem_label(&e))));
                    if hit.as_ref().map_or(true, |h| *h != last) {
                        if let Some(o) = app.get_webview_window("overlay") {
                            let payload = hit.as_ref().map(|(r, l)| { let r = rel(r); json!({"x": r.x, "y": r.y, "w": r.w, "h": r.h, "label": l}) });
                            let _ = o.emit("hover", payload);
                        }
                        last = hit.unwrap_or_default();
                    }
                }
                Ok(Msg::Start { mode, purpose }) => {
                    if let Some(c) = app.get_webview_window("composer") {
                        let _ = c.hide();
                    }
                    let _ = app.global_shortcut().register("Escape");
                    CONTROL_PICKING.store(mode == "control", SeqCst);
                    last = Default::default();
                    show_overlay(&app, &mode);
                    ctx = Some((mode, purpose));
                }
                Ok(Msg::Click(x, y)) => {
                    let Some((_, purpose)) = ctx.take_if(|c| c.0 == "control") else { continue };
                    CONTROL_PICKING.store(false, SeqCst);
                    if in_rect(&cancel_rect(&app), x, y) {
                        cancel(&app, &purpose);
                        continue;
                    }
                    match uia.at(x, y).map(|e| uia.describe(&e)).filter(|t| t.rect.w > 0) {
                        Some(t) => finish(&app, &purpose, t),
                        None => { // nothing pickable under the cursor: keep picking
                            ctx = Some(("control".into(), purpose));
                            CONTROL_PICKING.store(true, SeqCst);
                        }
                    }
                }
                Ok(Msg::Region(r)) => {
                    let Some((_, purpose)) = ctx.take_if(|c| c.0 == "region") else { continue };
                    end_pick(&app);
                    std::thread::sleep(Duration::from_millis(120));
                    let mut t = uia.at(r.x + r.w / 2, r.y + r.h / 2).map(|e| uia.describe(&e)).unwrap_or_default();
                    t = Target { kind: "region".into(), process: t.process, exe_path: t.exe_path, window_title: t.window_title, rect: r, ..Default::default() };
                    finish(&app, &purpose, t);
                }
                Ok(Msg::Cancel) => {
                    if let Some((_, purpose)) = ctx.take() {
                        cancel(&app, &purpose);
                    }
                }
            }
        }
    });
}

/// Brings the window a target came from to the front and flashes its rectangle. False if the window is gone.
pub fn show_targets(app: &AppHandle, targets: &[(Target, String)]) -> bool {
    let mut found = false;
    for (t, _) in targets {
        let title: Vec<u16> = t.window_title.encode_utf16().chain(Some(0)).collect();
        if t.window_title.is_empty() {
            continue;
        }
        unsafe {
            let h = FindWindowW(PCWSTR::null(), PCWSTR(title.as_ptr())).unwrap_or(HWND::default());
            if h.0.is_null() {
                continue;
            }
            found = true;
            if IsIconic(h).as_bool() {
                let _ = ShowWindow(h, SW_RESTORE);
            }
            let _ = SetForegroundWindow(h);
        }
    }
    if found {
        std::thread::sleep(Duration::from_millis(250));
        flash(app, targets.iter().map(|(t, l)| (t.rect.clone(), l.clone())).collect());
    }
    found
}
