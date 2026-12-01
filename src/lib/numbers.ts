/**
 * Общие помощники для числовых полей ввода.
 *
 * Оба чистят ввод до валидного числа и срезают невалидные ведущие нули
 * целой части ("01", "012"), чтобы ноль по умолчанию сразу перезаписывался
 * первой введённой цифрой. Это общее поведение для всех цифровых полей
 * проекта (см. AmountInput, ProductSheet, RecipeForm, RecipeView).
 */

/**
 * Приводит введённый текст к валидному десятичному виду: только цифры и один
 * десятичный разделитель (`.` или `,` → `.`), не более двух знаков после
 * запятой. Лишние разделители и нецифровые символы отбрасываются.
 * Невалидные ведущие нули целой части ("01", "012") срезаются.
 */
export function cleanDecimal(input: string): string {
  if (!input) return '';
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
  // Целая часть длиной >1 не должна начинаться с нуля ("05", "012") — срезаем.
  const intPart = out.split('.')[0];
  if (intPart.length > 1 && intPart.startsWith('0')) {
    out = out.replace(/^0+(?=\d)/, '');
  }
  return out;
}

/**
 * Приводит введённый текст к целому неотрицательному числу: только цифры.
 * Невалидные ведущие нули ("012" → "12") срезаются, одиночный "0" сохраняется.
 */
export function cleanInt(input: string): string {
  const digits = input.replace(/\D/g, '');
  return digits.replace(/^0+(?=\d)/, '');
}