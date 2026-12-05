use crate::services::notes::{default_store, AppError};
use serde::Serialize;
use std::fs;
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Manager};

const MAX_EXTERNAL_TEXT_BYTES: u64 = 5 * 1024 * 1024;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CustomFontEntry {
    pub name: String,
    pub file_name: String,
    pub path: String,
}

fn custom_root_dir() -> Result<PathBuf, AppError> {
    let store = default_store()?;
    let dir = store.data_dir().join("custom");
    fs::create_dir_all(&dir)?;
    Ok(dir)
}

fn custom_fonts_dir() -> Result<PathBuf, AppError> {
    let dir = custom_root_dir()?.join("fonts");
    fs::create_dir_all(&dir)?;
    Ok(dir)
}

fn is_supported_font_ext(path: &Path) -> bool {
    matches!(
        path.extension()
            .and_then(|e| e.to_str())
            .map(|e| e.to_ascii_lowercase())
            .as_deref(),
        Some("ttf" | "otf" | "woff2" | "woff")
    )
}

#[tauri::command]
pub fn custom_appearance_get() -> Result<String, AppError> {
    let path = custom_root_dir()?.join("appearance.json");
    if !path.is_file() {
        return Ok("{}".to_string());
    }
    fs::read_to_string(&path).map_err(|e| AppError {
        code: "io".into(),
        message: e.to_string(),
        details: Default::default(),
    })
}

#[tauri::command]
pub fn custom_appearance_save(content: String) -> Result<(), AppError> {
    let path = custom_root_dir()?.join("appearance.json");
    fs::write(&path, content).map_err(|e| AppError {
        code: "io".into(),
        message: e.to_string(),
        details: Default::default(),
    })
}

#[tauri::command]
pub fn custom_css_get() -> Result<String, AppError> {
    let path = custom_root_dir()?.join("custom.css");
    if !path.is_file() {
        let template = "/* 花笺外置自定义样式表\n * 修改后在设置面板点击「重载 custom.css」或重启即可生效\n */\n";
        let _ = fs::write(&path, template);
        return Ok(template.to_string());
    }
    fs::read_to_string(&path).map_err(|e| AppError {
        code: "io".into(),
        message: e.to_string(),
        details: Default::default(),
    })
}

#[tauri::command]
pub fn custom_css_path() -> Result<String, AppError> {
    let path = custom_root_dir()?.join("custom.css");
    Ok(path.to_string_lossy().to_string())
}

#[tauri::command]
pub fn custom_fonts_list() -> Result<Vec<CustomFontEntry>, AppError> {
    let dir = custom_fonts_dir()?;
    let mut entries = Vec::new();
    for entry in fs::read_dir(&dir)? {
        let entry = entry?;
        let path = entry.path();
        if !path.is_file() || !is_supported_font_ext(&path) {
            continue;
        }
        let file_name = path
            .file_name()
            .and_then(|n| n.to_str())
            .unwrap_or_default()
            .to_string();
        let name = path
            .file_stem()
            .and_then(|s| s.to_str())
            .unwrap_or(&file_name)
            .to_string();
        entries.push(CustomFontEntry {
            name,
            file_name,
            path: path.to_string_lossy().to_string(),
        });
    }
    entries.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
    Ok(entries)
}

#[tauri::command]
pub fn custom_fonts_import(app: AppHandle, source_path: String) -> Result<CustomFontEntry, AppError> {
    let source = PathBuf::from(source_path.trim());
    if !source.is_file() || !is_supported_font_ext(&source) {
        return Err(AppError {
            code: "invalidFont".into(),
            message: "仅支持导入 .ttf / .otf / .woff2 / .woff 字体文件".into(),
            details: Default::default(),
        });
    }
    let dir = custom_fonts_dir()?;
    let _ = app.asset_protocol_scope().allow_directory(&dir, true);
    let file_name = source
        .file_name()
        .and_then(|n| n.to_str())
        .ok_or_else(|| AppError {
            code: "invalidFont".into(),
            message: "无效的字体文件名".into(),
            details: Default::default(),
        })?
        .to_string();
    let dest = dir.join(&file_name);
    fs::copy(&source, &dest)?;
    let name = dest
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or(&file_name)
        .to_string();
    Ok(CustomFontEntry {
        name,
        file_name,
        path: dest.to_string_lossy().to_string(),
    })
}

#[tauri::command]
pub fn read_external_text_safe(path: String) -> Result<String, AppError> {
    let p = PathBuf::from(&path);
    let meta = fs::metadata(&p)?;
    if !meta.is_file() {
        return Err(AppError {
            code: "invalidFile".into(),
            message: "目标不是文件".into(),
            details: Default::default(),
        });
    }
    if meta.len() > MAX_EXTERNAL_TEXT_BYTES {
        return Err(AppError {
            code: "fileTooLarge".into(),
            message: "文件超过 5 MB 上限，已拦截".into(),
            details: Default::default(),
        });
    }
    let bytes = fs::read(&p)?;
    let probe_len = bytes.len().min(8192);
    if bytes[..probe_len].contains(&0u8) {
        return Err(AppError {
            code: "binaryFile".into(),
            message: "检测到二进制文件，暂不支持作为文本导入".into(),
            details: Default::default(),
        });
    }
    let raw = String::from_utf8(bytes).map_err(|_| AppError {
        code: "encoding".into(),
        message: "文件不是有效的 UTF-8 文本编码".into(),
        details: Default::default(),
    })?;
    let without_bom = raw.strip_prefix('\u{feff}').unwrap_or(&raw);
    Ok(without_bom.replace("\r\n", "\n").replace('\r', "\n"))
}
