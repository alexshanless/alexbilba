function markdown(node: Node): string {
  if (!(node instanceof Element)) return node.textContent ?? '';
  const content = Array.from(node.childNodes, markdown).join('').trim();
  switch (node.tagName) {
    case 'H1':
    case 'H2':
    case 'H3':
      return '#'.repeat(Number(node.tagName[1])) + ' ' + content + '\n\n';
    case 'A':
      return `[${content}](${(node as HTMLAnchorElement).href})`;
    case 'LI': {
      const prefix = node.parentElement instanceof HTMLOListElement
        ? (Array.from(node.parentElement.children).indexOf(node) + 1) + '. ' : '- ';
      return prefix + content.replace(/^### /, '').replace(/\n+/g, ' — ') + '\n';
    }
    case 'P':
      return '\n\n' + content + '\n\n';
    case 'DIV':
    case 'UL':
    case 'OL':
    case 'SECTION':
      return content + '\n\n';
    default:
      return content;
  }
}

const button = document.querySelector('button')!;
const fallback = document.querySelector('textarea')!;
const copyStatus = document.querySelector('[role="status"]')!;
button.addEventListener('click', async () => {
  const text = markdown(document.querySelector('main')!).replace(/\n{3,}/g, '\n\n').trim();
  try {
    await navigator.clipboard.writeText(text);
    fallback.hidden = true;
    copyStatus.textContent = 'Copied';
  } catch {
    fallback.value = text;
    fallback.hidden = false;
    fallback.focus();
    fallback.select();
    copyStatus.textContent = 'Copy blocked, select the text';
  }
});
button.hidden = false;
