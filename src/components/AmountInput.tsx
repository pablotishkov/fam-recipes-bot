import { useEffect, useRef, useState, type CSSProperties, type ChangeEvent } from 'react';
import { cleanDecimal } from '../lib/numbers';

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
 * Поле ввода числа, которое хранит сырой текст, чтобы курсор не перескакивал
 * при редактировании и значение не обнулялось при удалении до нуля.
 * Поддерживает дробные до сотых (например 0.2 кг, 0.5 банки), разделитель —
 * `.` или `,`. Ведущие нули у целой части длиной >1 срезаются.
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
    if (cleaned === text) return;
    setText(cleaned);
    onChange(parseAmount(cleaned));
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