// Canvas may prefix an enrollment label with a program, a code and a section.
// Only strip the pattern when the leading code can be recognized.
const programPrefix = /^(?:研|本|博|硕|本科|研究生|硕士|博士)\s*[-–—]\s*/;
const courseCodePrefix = /^([A-Z]{2,8}(?:[ -])?\d{2,6}[A-Z]?)(?=\s*[-–—]|$)/i;
const leadingSegment = /^\s*-\s*([^\s-]+)(?=\s*[-–—]|$)/;
const codeSegment = /^(?:[A-Z]{1,3}\d{1,4}|\d{2,4})$/i;
const classDescription = /^(?:双学位班|双学位|联合培养班|留学生班|国际班|普通班|全英文班|全日制班|非全日制班)\s*[-–—]\s*/;

export function splitCanvasLabel(value: string) {
  const label = value.trim().replace(programPrefix, '');
  const prefix = courseCodePrefix.exec(label);
  if (!prefix) return null;

  const [head, rawCode] = prefix;
  let code = rawCode;
  let rest = label.slice(head.length);
  // Consume only known code-shaped components at the front, never split the title.
  for (let segment = leadingSegment.exec(rest); segment && codeSegment.test(segment[1]); segment = leadingSegment.exec(rest)) {
    code += `-${segment[1]}`;
    rest = rest.slice(segment[0].length);
  }
  const title = rest.replace(/^\s*[-–—]\s*/, '').replace(classDescription, '').trim();
  return { code, title };
}

export function canvasDisplayTitle(original: string) {
  return splitCanvasLabel(original)?.title || original;
}
