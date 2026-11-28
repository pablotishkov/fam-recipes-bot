import { useEffect, useRef, useState, type CSSProperties, type ChangeEvent } from 'react';

interface Props {
  value: number;
  onChange: (n: number) => void;
  className?: string;
  style?: CSSProperties;
  placeholder?: string;
  title?: string;
}

/** Парсинг отформатированной десятичной строки в число. */
function parseAmount(str: string): number {
  if (!str) return 0;
  const n = Number(str);
  return Number.isFinite(n) ? n : 0;
}

/**
 * Приводит введённый текст к валидному десятичному виду: только цифры и один
 * десятичный разделитель (`.` или `,` → `.`), не более двух знаков после
 * запятой. Лишние разделители и нецифровые символы отбрасываются.
 */
function cleanDecimal(input: string): { value: string; valid: boolean } {
  if (!input) return { value: '', valid: true };
  let out = '';
  let seenDot = false;
  let decimals = 0;
  for (const ch of input) {
    if (ch >= '0' && ch <= '9') {
      if (seenDot) {
        if (decimals >= 2) continue; // больше сотых не пропускаем
        decimals++;
      }
      out += ch;
    } else if ((ch === '.' || ch === ',') && !seenDot) {
      seenDot = true;
      out += '.';
    }
  }
  // Целая часть длиной >1 не должна начинаться с нуля ("05", "012").
  const intPart = out.split('.')[0];
  if (intPart.length > 1 && intPart.startsWith('0')) return { value: out, valid: false };
  return { value: out, valid: true };
}

/**
 * Поле ввода числа, которое хранит сырой текст, чтобы курсор не перескакивал
 * при редактировании и значение не обнулялось при удалении до нуля.
 * Поддерживает дробные до сотых (например 0.2 кг, 0.5 банки), разделитель —
 * `.` или `,`. Ведущие нули у целой части длиной >1 блокируются.
 */
export function AmountInput({ value, onChange, ...rest }: Props) {
  const [text, setText] = useState(String(value));
  const focused = useRef(false);

  // Внешнее изменение значения (например, пересчёт пропорций) отражаем,
  // только если поле не в фокусе — иначе теряем то, что вводит пользователь.
  useEffect(() => {
    if (!focused.current) setText(String(value));
  }, [value]);

  function handleChange(e: ChangeEvent<HTMLInputElement>) {
    const cleaned = cleanDecimal(e.target.value);
    if (!cleaned.valid) return; // отклоняем ввод, образующий невалидный ведущий ноль
    if (cleaned.value === text) return;
    setText(cleaned.value);
    onChange(parseAmount(cleaned.value));
  }

  return (
    <input
      type="text"
      inputMode="decimal"
      autoComplete="off"
      {...rest}
      value={text}
      onFocus={() => {
        focused.current = true;
      }}
      onBlur={() => {
        focused.current = false;
        setText(String(value));
      }}
      onChange={handleChange}
    />
  );
}