import { useState } from 'react';
import type { Category, Family, FamilyMember } from '../types';
import { addCategory, deleteCategory, getCategories, updateCategory } from '../lib/store';
import { BackButton } from '../components/BackButton';

interface Props {
  family: Family;
  /** Участники семьи (имена для отображения чипсами). */
  members: FamilyMember[];
  onBack: () => void;
  onLeave: () => void;
  /** Переименование семьи (в Supabase-режиме — в БД, иначе — localStorage). */
  onRename: (name: string) => void;
  /** Переход на экран персональных настроек. */
  onOpenPersonalization: () => void;
}

export function FamilyScreen({ family, members, onBack, onLeave, onRename, onOpenPersonalization }: Props) {
  const [name, setName] = useState(family.name);
  const [saved, setSaved] = useState(false);
  const [cats, setCats] = useState<Category[]>(() => getCategories());
  const [newCat, setNewCat] = useState('');
  const [renames, setRenames] = useState<Record<string, string>>({});
  const [copied, setCopied] = useState<'bot' | 'code' | null>(null);

  // Ссылка на бота (без startapp) — по клику копируется в буфер.
  const botLink = 'https://t.me/FamReceiptsBot';

  function copyText(text: string, which: 'bot' | 'code') {
    const done = () => {
      setCopied(which);
      setTimeout(() => setCopied((c) => (c === which ? null : c)), 1600);
    };

    // Основной путь — Clipboard API; в Telegram WebView (и в не-https)
    // он может быть недоступен, поэтому есть fallback через execCommand.
    if (navigator.clipboard?.writeText) {
      navigator.clipboard
        .writeText(text)
        .then(done)
        .catch(() => fallbackCopy(text, done));
    } else {
      fallbackCopy(text, done);
    }
  }

  function fallbackCopy(text: string, done: () => void) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      done();
    } catch {
      // Буфер недоступен — ничего не делаем, ссылка видна на экране.
    }
  }

  function refreshCats() {
    setCats(getCategories());
  }

  function addCat() {
    const n = newCat.trim();
    if (!n) return;
    addCategory(n, family.id);
    setNewCat('');
    refreshCats();
  }

  function renameCat(id: string) {
    const n = (renames[id] ?? '').trim();
    if (!n) return;
    updateCategory(id, n, family.id);
    refreshCats();
  }

  function removeCat(id: string) {
    if (!window.confirm('Удалить категорию? Рецепты из неё перейдут в «Общие».')) return;
    deleteCategory(id, family.id);
    refreshCats();
  }

  function handleSave() {
    if (!name.trim()) return;
    onRename(name.trim());
    setSaved(true);
    setTimeout(() => setSaved(false), 1500);
  }

  async function copyCode() {
    copyText(family.inviteCode, 'code');
  }

  return (
    <div style={{ paddingBottom: 20 }}>
      <div className="topbar">
        <BackButton onClick={onBack} />
        <h1 style={{ fontSize: 17 }}>Настройки семьи</h1>
        <span style={{ width: 48 }} />
      </div>

      <div className="field">
        <label>Название семьи</label>
        <input
          className="input"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setSaved(false);
          }}
          placeholder="Например, Тишковы"
        />
        <button
          className="btn btn-primary btn-block"
          style={{ marginTop: 10 }}
          onClick={handleSave}
        >
          {saved ? '✓ Сохранено' : 'Сохранить'}
        </button>
      </div>

      <div className="section-title">Приглашение</div>

      {/* Блок: ссылка на бота (без startapp) — по клику копируется */}
      <div className="card" style={{ marginBottom: 10, textAlign: 'center' }}>
        <div className="muted" style={{ fontSize: 13, marginBottom: 8 }}>
          Отправьте членам семьи ссылку на бота
        </div>
        <button className="btn btn-block" onClick={() => copyText(botLink, 'bot')}>
          {copied === 'bot' ? '✓ Ссылка скопирована' : botLink}
        </button>
      </div>

      {/* Блок: код-приглашение — по клику на код копируется сам код */}
      <div className="card" style={{ textAlign: 'center' }}>
        <div className="muted" style={{ fontSize: 13, marginBottom: 6 }}>
          Поделитесь кодом семьи с родными
        </div>
        <div
          role="button"
          tabIndex={0}
          onClick={copyCode}
          onKeyDown={(e) => e.key === 'Enter' && copyCode()}
          style={{
            fontSize: 15,
            fontWeight: copied === 'code' ? 600 : 800,
            letterSpacing: copied === 'code' ? 0 : 5,
            background: 'var(--surface-2)',
            borderRadius: 10,
            padding: '10px 0',
            cursor: 'pointer',
            userSelect: 'none',
          }}
          title="Скопировать код"
        >
          {copied === 'code' ? '✓ Код скопирован' : family.inviteCode}
        </div>
      </div>

      <div className="section-title">Участники</div>
      <div className="card">
        <p className="muted" style={{ margin: 0 }}>
          Все члены семьи видят и редактируют общие рецепты. Приглашайте новых по
          коду выше.
        </p>
        {members.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
            {members.map((m) => (
              <span
                key={m.id}
                style={{
                  padding: '7px 14px',
                  borderRadius: 999,
                  border: '1px solid var(--border)',
                  background: 'var(--surface-2)',
                  color: 'var(--text)',
                  fontSize: 13,
                  fontWeight: 500,
                }}
              >
                {m.name}
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="section-title">Персонализация</div>
      <div className="card">
        <p className="muted" style={{ margin: '0 0 10px' }}>
          Настройки под себя — они применяются только для вас и не зависят от
          семьи.
        </p>
        <button className="btn btn-block" onClick={onOpenPersonalization}>
          Настроить цвет и тему
        </button>
      </div>

      <div className="section-title">Категории рецептов</div>
      <p className="muted" style={{ fontSize: 13, margin: '0 0 8px' }}>
        «Общие» — рецепты без категории. Созданные категории появятся на главном
        экране как фильтры.
      </p>

      {cats.map((c) => (
        <div key={c.id} className="row cat-row">
          <input
            className="input"
            value={renames[c.id] ?? c.name}
            placeholder="Название категории"
            onChange={(e) => setRenames((r) => ({ ...r, [c.id]: e.target.value }))}
          />
          <button
            className="btn btn-sm"
            onClick={() => renameCat(c.id)}
            aria-label="Сохранить категорию"
          >
            ✓
          </button>
          <button
            className="btn btn-sm btn-danger"
            onClick={() => removeCat(c.id)}
            aria-label="Удалить категорию"
          >
            ✕
          </button>
        </div>
      ))}

      <div className="row cat-row">
        <input
          className="input"
          value={newCat}
          placeholder="Новая категория"
          onChange={(e) => setNewCat(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && addCat()}
        />
        <button className="btn btn-sm btn-primary" onClick={addCat} aria-label="Добавить категорию">
          +
        </button>
      </div>

      <div className="section-title">Выход</div>
      <button
        className="btn btn-danger btn-block"
        onClick={() => {
          if (window.confirm('Выйти из семьи и вернуться к экрану входа?')) onLeave();
        }}
      >
        Выйти из семьи
      </button>
    </div>
  );
}