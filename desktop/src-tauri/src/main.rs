#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod format;
mod pick;
mod store;

use std::sync::Mutex;
use store::{Item, Rect, Store};
use tauri::menu::{Menu, MenuItem};
use tauri::tray::TrayIconBuilder;
use tauri::{AppHandle, Emitter, Manager, State, WebviewUrl, WebviewWindowBuilder, WindowEvent};
use tauri_plugin_clipboard_manager::ClipboardExt;
use tauri_plugin_global_shortcut::{Code, Modifiers, Shortcut, ShortcutState};

struct AppState {
    store: Mutex<Store>,
}

fn now_ms() -> u64 {
    std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_millis() as u64).unwrap_or(0)
}

fn changed(app: &AppHandle) {
    let _ = app.emit("items-changed", ());
}

fn remove_shots(shots: Vec<String>) {
    for s in shots.into_iter().filter(|s| !s.is_empty()) {
        let _ = std::fs::remove_file(s);
    }
}

#[tauri::command]
fn list_items(st: State<AppState>) -> Store {
    let s = st.store.lock().unwrap();
    Store { next_n: s.next_n, items: s.items.clone() }
}

#[tauri::command]
fn save_item(app: AppHandle, st: State<AppState>, item: Item) -> Item {
    let mut s = st.store.lock().unwrap();
    let it = s.upsert(item, now_ms());
    s.save();
    drop(s);
    changed(&app);
    it
}

#[tauri::command]
fn delete_item(app: AppHandle, st: State<AppState>, id: String) {
    let mut s = st.store.lock().unwrap();
    let shots = s.delete(&id);
    s.save();
    drop(s);
    remove_shots(shots);
    changed(&app);
}

#[tauri::command]
fn clear_items(app: AppHandle, st: State<AppState>) {
    let mut s = st.store.lock().unwrap();
    let shots = s.clear();
    s.save();
    drop(s);
    remove_shots(shots);
    changed(&app);
}

/// Copies Markdown for one item (plus the items its comment refers to) or, with no id, for all items.
#[tauri::command]
fn copy_markdown(app: AppHandle, st: State<AppState>, id: Option<String>) -> Result<usize, String> {
    let s = st.store.lock().unwrap();
    let picked: Vec<Item> = match &id {
        None => s.items.clone(),
        Some(id) => {
            let it = s.items.iter().find(|i| &i.id == id).ok_or("item not found")?;
            let refs = format::refs_in(&it.comment);
            s.items.iter().filter(|i| i.id == it.id || refs.contains(&i.n)).cloned().collect() // stored in n order
        }
    };
    drop(s);
    app.clipboard().write_text(format::format_feedback(&picked)).map_err(|e| e.to_string())?;
    Ok(picked.len())
}

#[tauri::command]
fn start_pick(mode: String, purpose: String) {
    pick::send(pick::Msg::Start { mode, purpose });
}

#[tauri::command]
fn region_done(x: i32, y: i32, w: i32, h: i32) {
    let vs = pick::virtual_screen();
    pick::send(pick::Msg::Region(Rect { x: x + vs.x, y: y + vs.y, w, h }));
}

#[tauri::command]
fn cancel_pick() {
    pick::send(pick::Msg::Cancel);
}

#[tauri::command]
fn hide_overlay(app: AppHandle) {
    pick::hide_overlay(&app);
}

#[tauri::command]
fn close_composer(app: AppHandle) {
    if let Some(c) = app.get_webview_window("composer") {
        let _ = c.hide();
    }
}

#[tauri::command]
fn open_composer(app: AppHandle, item: Item) {
    if let Some(c) = app.get_webview_window("composer") {
        let _ = c.emit("draft", item);
        pick::raise(&c, true);
    }
}

/// Flashes where an item's targets were. False when none of their windows exist any more.
#[tauri::command]
fn show_item(app: AppHandle, st: State<AppState>, id: String) -> bool {
    let item = st.store.lock().unwrap().items.iter().find(|i| i.id == id).cloned();
    let Some(it) = item else { return false };
    let many = it.targets.len() > 1;
    let targets: Vec<_> = it.targets.iter().enumerate()
        .map(|(i, t)| (t.clone(), format!("#{}{}", it.n, if many { ((b'a' + (i % 26) as u8) as char).to_string() } else { String::new() })))
        .collect();
    pick::show_targets(&app, &targets)
}

fn open_items(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("items") {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
    }
}

/// A pick started while the composer is open adds a target to it instead of replacing the draft.
fn hotkey_pick(app: &AppHandle, mode: &str) {
    let open = app.get_webview_window("composer").and_then(|c| c.is_visible().ok()).unwrap_or(false);
    pick::send(pick::Msg::Start { mode: mode.into(), purpose: if open { "add" } else { "new" }.into() });
}

fn hide_on_close(app: &AppHandle, label: &str) {
    if let Some(w) = app.get_webview_window(label) {
        let w2 = w.clone();
        w.on_window_event(move |e| {
            if let WindowEvent::CloseRequested { api, .. } = e {
                api.prevent_close();
                let _ = w2.hide();
            }
        });
    }
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, sc, ev| {
                    if ev.state() != ShortcutState::Pressed {
                        return;
                    }
                    match sc.key {
                        Code::Escape => pick::send(pick::Msg::Cancel),
                        Code::KeyN => hotkey_pick(app, "control"),
                        Code::KeyR => hotkey_pick(app, "region"),
                        Code::KeyI => open_items(app),
                        _ => {}
                    }
                })
                .build(),
        )
        .manage(AppState { store: Mutex::new(Store::load()) })
        .invoke_handler(tauri::generate_handler![
            list_items, save_item, delete_item, clear_items, copy_markdown, start_pick, region_done, cancel_pick,
            hide_overlay, close_composer, open_composer, show_item
        ])
        .setup(|app| {
            let h = app.handle().clone();
            WebviewWindowBuilder::new(&h, "overlay", WebviewUrl::App("overlay.html".into())).title("yravgCapture overlay")
                .transparent(true).decorations(false).shadow(false).always_on_top(true).skip_taskbar(true)
                .resizable(false).focusable(false).focused(false).visible(false).build()?;
            WebviewWindowBuilder::new(&h, "composer", WebviewUrl::App("composer.html".into()))
                .title("yravgCapture - Comment").inner_size(460.0, 430.0).always_on_top(true).visible(false)
                .theme(Some(tauri::Theme::Dark)).build()?;
            WebviewWindowBuilder::new(&h, "items", WebviewUrl::App("items.html".into()))
                .title("yravgCapture - Items").inner_size(560.0, 520.0).visible(false)
                .theme(Some(tauri::Theme::Dark)).build()?;
            hide_on_close(&h, "composer");
            hide_on_close(&h, "items");

            let menu = Menu::with_items(&h, &[
                &MenuItem::with_id(&h, "pick-control", "Pick control (Ctrl+Alt+N)", true, None::<&str>)?,
                &MenuItem::with_id(&h, "pick-region", "Pick region (Ctrl+Alt+R)", true, None::<&str>)?,
                &MenuItem::with_id(&h, "items", "Items (Ctrl+Alt+I)", true, None::<&str>)?,
                &MenuItem::with_id(&h, "quit", "Quit", true, None::<&str>)?,
            ])?;
            TrayIconBuilder::new()
                .icon(app.default_window_icon().cloned().ok_or("no app icon")?)
                .tooltip("yravgCapture")
                .menu(&menu)
                .on_menu_event(|app, e| match e.id.as_ref() {
                    "pick-control" => hotkey_pick(app, "control"),
                    "pick-region" => hotkey_pick(app, "region"),
                    "items" => open_items(app),
                    _ => app.exit(0),
                })
                .build(app)?;

            use tauri_plugin_global_shortcut::GlobalShortcutExt;
            let m = Modifiers::CONTROL | Modifiers::ALT;
            for k in [Code::KeyN, Code::KeyR, Code::KeyI] {
                if let Err(e) = app.global_shortcut().register(Shortcut::new(Some(m), k)) {
                    eprintln!("hotkey {k:?} not registered (already used?): {e}"); // tray menu still works
                }
            }
            pick::spawn(h);
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running yravgCapture");
}
