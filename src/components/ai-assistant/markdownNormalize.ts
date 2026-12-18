export function normalizePersianMarkdown(text: string): string {
  if (!text) return '';
  let res = text;

  // 1. Ensure space after heading hashes (# through ######)
  res = res.replace(/^(#{1,6})([^\s#])/gm, '$1 $2');

  // 2. Ensure blank lines before and after tables
  const lines = res.split('\n');
  const processedLines: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const isTableLine = line.trim().startsWith('|') && line.trim().endsWith('|');
    const prevLine = i > 0 ? lines[i - 1].trim() : '';
    const nextLine = i < lines.length - 1 ? lines[i + 1].trim() : '';

    if (isTableLine) {
      if (i > 0 && prevLine !== '' && !prevLine.startsWith('|')) {
        processedLines.push('');
      }
      processedLines.push(line);
      if (i < lines.length - 1 && nextLine !== '' && !nextLine.startsWith('|')) {
        processedLines.push('');
      }
    } else {
      processedLines.push(line);
    }
  }
  res = processedLines.join('\n');

  // 3. Fix Persian bold/italic punctuation gluing
  res = res.replace(/\*\*([^*]+?)([«»:,،؛()]+)\*\*/g, '**$1**$2');
  res = res.replace(/\*\*([«»:,،؛()]+)([^*]+?)\*\*/g, '$1**$2**');

  return res;
}
