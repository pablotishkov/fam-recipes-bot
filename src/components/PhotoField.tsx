import { useRef, useState } from 'react';
import { deleteRecipePhotos } from '../lib/photos';

interface Props {
  value?: string;
  onChange: (dataUrl: string | undefined) => void;
  label?: string;
  /** Асинхронная загрузка фото (сжатие + Storage). Если задан — результат onChange — URL/dataURL после загрузки. */
  onUpload?: (file: File) => Promise<string>;
  /** Компактный режим: маленькая кнопка-иконка вместо широкой области (для шагов). */
  compact?: boolean;
  /** Блокирует выбор фото (например, когда фото уже добавлено). */
  disabled?: boolean;
}

/** Поле загрузки фото: выбор из галереи/камеры устройства, предпросмотр. */
export function PhotoField({ value, onChange, label, onUpload, compact, disabled }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  function removePhoto() {
    const url = value;
    // Сразу убираем фото из формы.
    onChange(undefined);
    // И удаляем файл из Storage (для base64/dataURL — no-op).
    if (url) deleteRecipePhotos([url]).catch((e) => console.error('photo delete', e));
  }

  async function onFile(file?: File) {
    if (!file || uploading) return;
    if (onUpload) {
      setUploading(true);
      try {
        const url = await onUpload(file);
        onChange(url);
      } catch (e) {
        window.alert(`Не удалось загрузить фото: ${e instanceof Error ? e.message : String(e)}`);
      } finally {
        setUploading(false);
      }
      // Сбрасываем input, чтобы повторный выбор того же файла снова сработал.
      if (inputRef.current) inputRef.current.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => onChange(reader.result as string);
    reader.readAsDataURL(file);
  }

  // Компактный режим: маленькая кнопка-иконка (для шагов). Размещается в строке
  // управления шагом, поэтому рендерит только кнопку — без превью. Превью и
  // удаление фото в этом случае берёт на себя вызывающий экран.
  if (compact) {
    return (
      <div>
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          style={{ display: 'none' }}
          onChange={(e) => onFile(e.target.files?.[0])}
        />
        <button
          onClick={() => inputRef.current?.click()}
          disabled={uploading || disabled}
          title={disabled ? 'Фото уже добавлено' : (label ?? 'Добавить фото')}
          aria-label={label ?? 'Добавить фото'}
          style={{
            width: 44,
            height: 44,
            padding: 0,
            fontSize: 24,
            lineHeight: 1,
            border: '1px dashed var(--border)',
            borderRadius: 10,
            background: 'var(--surface)',
            color: 'var(--text-2)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            ...(disabled || uploading
              ? { opacity: 0.4, cursor: 'not-allowed' }
              : {}),
          }}
        >
          {uploading ? <div className="spinner" /> : '📷'}
        </button>
      </div>
    );
  }

  if (value) {
    return (
      <div>
        <img
          src={value}
          alt="Фото"
          style={{
            width: '100%',
            maxHeight: 220,
            objectFit: 'contain',
            background: 'var(--surface-2)',
            borderRadius: 12,
            display: 'block',
          }}
        />
        <button
          className="btn btn-sm btn-danger"
          style={{ marginTop: 8 }}
          onClick={removePhoto}
        >
          Удалить фото
        </button>
      </div>
    );
  }

  return (
    <div>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        style={{ display: 'none' }}
        onChange={(e) => onFile(e.target.files?.[0])}
      />
      <button
        className="btn btn-block"
        style={{ height: 96, border: '1px dashed var(--border)', background: 'var(--surface)' }}
        onClick={() => inputRef.current?.click()}
        disabled={uploading}
      >
        <div>
          <div style={{ height: 28, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            {uploading ? <div className="spinner" /> : <div style={{ fontSize: 26 }}>📷</div>}
          </div>
          <div style={{ fontSize: 13 }}>{uploading ? 'Загрузка…' : label ?? 'Добавить фото'}</div>
        </div>
      </button>
    </div>
  );
}