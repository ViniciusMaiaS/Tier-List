const $ = (selector) => document.querySelector(selector);
const TYPES = ['image/jpeg', 'image/png', 'image/webp'];

let nextId = 1;
let selectedId = null;
let dirty = false;
let lang = 'pt';

const t = (key) => TEXT[lang][key];
// Nome e título no idioma atual (o que o usuário escreve não é traduzido)
const nameOf = (thing) => (lang === 'en' && thing.en) || thing.name;
const titleOf = (data) => (lang === 'en' && data.titleEn) || data.title;

const newTier = (name, color, en) => ({ id: nextId++, name, en, color, items: [] });
const newList = () => ({
  title: '',
  pool: [],
  tiers: [
    newTier('S', '#ff7f7f'),
    newTier('A', '#ffbf7f'),
    newTier('B', '#ffff7f'),
    newTier('C', '#7fff7f'),
    newTier('D', '#7fbfff'),
  ],
});

let lists = [newList()];
let current = 0;

const list = () => lists[current];
const zones = () => [list().pool, ...list().tiers.map((tier) => tier.items)];
const findItem = (id) => zones().flat().find((item) => item.id === id);

function element(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

function change() {
  dirty = true;
  render();
}

// Move um item para uma área, antes de outro item ou no final
function move(id, target, beforeId) {
  const item = findItem(id);
  if (!item || id === beforeId) return;
  for (const zone of zones()) {
    const index = zone.indexOf(item);
    if (index >= 0) zone.splice(index, 1);
  }
  const position = target.findIndex((other) => other.id === beforeId);
  target.splice(position < 0 ? target.length : position, 0, item);
  selectedId = null;
  change();
}

function addItem(name, img = null, en) {
  list().pool.push({ id: nextId++, name, en, img });
  change();
}

function addFiles(files) {
  if ($('main').hidden) return; // ainda na tela inicial
  for (const file of files) {
    if (!TYPES.includes(file.type)) {
      alert(`${file.name}: ${t('badType')}`);
      continue;
    }
    const target = list();
    const reader = new FileReader();
    reader.onload = () => {
      target.pool.push({ id: nextId++, name: file.name.replace(/\.[^.]+$/, ''), img: reader.result });
      change();
    };
    reader.readAsDataURL(file);
  }
}

function itemElement(item, zone) {
  const node = element('div', {
    className: item.id === selectedId ? 'item selected' : 'item',
    draggable: true,
    tabIndex: 0,
    title: nameOf(item), // nome mostrado ao passar o mouse
  });

  const name = nameOf(item);
  if (item.img) {
    const image = element('img', { src: item.img, alt: name, draggable: false });
    const caption = element('span', { className: 'caption', textContent: name, hidden: !name });
    // Sem a foto, mostra só o nome
    image.onerror = () => node.replaceChildren(name);
    node.append(image, caption);
  } else {
    node.textContent = name;
  }

  node.onclick = (event) => {
    event.stopPropagation();
    if (selectedId && selectedId !== item.id) return move(selectedId, zone, item.id);
    selectedId = selectedId === item.id ? null : item.id;
    render();
  };
  node.onkeydown = (event) => event.key === 'Enter' && node.click();
  node.ondragstart = (event) => {
    getSelection().removeAllRanges(); // evita arrastar junto uma seleção antiga
    event.dataTransfer.setData('text/id', item.id);
  };
  node.ondrop = (event) => {
    const id = Number(event.dataTransfer.getData('text/id'));
    if (!id) return;
    event.preventDefault();
    event.stopPropagation();
    move(id, zone, item.id);
  };
  return node;
}

function setupZone(node, zone) {
  node.replaceChildren(...zone.map((item) => itemElement(item, zone)));
  node.onclick = () => selectedId && move(selectedId, zone);
  node.ondrop = (event) => {
    const id = Number(event.dataTransfer.getData('text/id'));
    if (id) move(id, zone);
  };
}

function tierElement(tier, index) {
  const tiers = list().tiers;

  const name = element('div', {
    className: 'name',
    contentEditable: 'true',
    textContent: nameOf(tier),
    ariaLabel: t('tierName'),
  });
  name.oninput = () => {
    tier.name = name.textContent;
    delete tier.en;
    dirty = true;
    fitName(name);
  };
  name.onkeydown = (event) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    name.blur();
  };

  const color = element('input', { type: 'color', value: tier.color, title: t('tierColor') });
  color.onchange = () => { tier.color = color.value; change(); };

  const handle = element('button', { className: 'handle', textContent: '⠿', title: t('moveTier') });
  handle.onpointerdown = (event) => dragTier(event, index);

  const remove = element('button', { textContent: '✕', title: t('removeTier') });
  remove.onclick = () => {
    list().pool.push(...tier.items);
    tiers.splice(index, 1);
    change();
  };

  const label = element('div', { className: 'label' }, name);
  label.style.background = tier.color;
  label.style.color = textColor(tier.color);

  const items = element('div', { className: 'items' });
  setupZone(items, tier.items);
  const controls = element('div', { className: 'controls' }, color, remove, handle);
  return element('div', { className: 'tier' }, label, items, controls);
}

// Diminui a letra até a maior palavra caber, antes de quebrá-la
function fitName(node) {
  let size = 19;
  node.style.fontSize = `${size}px`;
  node.style.overflowWrap = 'normal';
  while (size > 10 && node.scrollWidth > node.clientWidth) {
    node.style.fontSize = `${--size}px`;
  }
  node.style.overflowWrap = '';
}

// Segura o puxador e solta o nível na nova posição (mouse e toque)
function dragTier(event, from) {
  const handle = event.currentTarget;
  const rows = [...$('#tiers').children];
  let to = from;

  handle.setPointerCapture(event.pointerId);
  rows[from].classList.add('dragging');

  handle.onpointermove = (moveEvent) => {
    const found = rows.findIndex((row) => moveEvent.clientY < row.getBoundingClientRect().bottom);
    to = found < 0 ? rows.length - 1 : found;
    rows.forEach((row, i) => row.classList.toggle('over', i === to && i !== from));
  };

  handle.onpointerup = () => {
    const tiers = list().tiers;
    tiers.splice(to, 0, ...tiers.splice(from, 1));
    if (to !== from) dirty = true;
    render();
  };
  handle.onpointercancel = render;
}

function renderTabs() {
  const tabs = lists.map((data, index) => {
    const tab = element('button', {
      className: index === current ? 'tab active' : 'tab',
      textContent: titleOf(data) || `Tier list ${index + 1}`,
    });
    tab.onclick = () => { current = index; selectedId = null; render(); };
    return tab;
  });

  const add = element('button', { textContent: '+', title: t('newTab') });
  add.onclick = () => openTab(newList());

  const close = element('button', { textContent: t('closeTab'), hidden: lists.length === 1 });
  close.onclick = () => {
    if (!confirm(t('confirmClose'))) return;
    lists.splice(current, 1);
    current = Math.max(0, current - 1);
    selectedId = null;
    change();
  };

  $('#tabs').replaceChildren(...tabs, add, close);
}

function openTab(data) {
  lists.push(data);
  current = lists.length - 1;
  selectedId = null;
  change();
}

function render() {
  renderTabs();
  $('#title').value = titleOf(list());
  $('#tiers').replaceChildren(...list().tiers.map(tierElement));
  setupZone($('#pool'), list().pool);
  document.querySelectorAll('.name').forEach(fitName);

  const item = findItem(selectedId);
  $('#selected').hidden = !item;
  $('#item-name').value = item ? nameOf(item) : '';
}

// Texto preto ou branco, conforme o fundo
function textColor(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return r * 0.299 + g * 0.587 + b * 0.114 > 140 ? '#000000' : '#ffffff';
}

async function download() {
  const { tiers } = list();
  const title = titleOf(list());
  const size = 100, side = 140, line = 4, pad = 16, gap = 6, top = 80, columns = 8;
  const width = side + line + columns * size;
  const height = (tier) => Math.max(1, Math.ceil(tier.items.length / columns)) * size;

  // Lê as cores do tema escolhido
  const styles = getComputedStyle(document.documentElement);
  const theme = (name) => styles.getPropertyValue(name).trim();

  const canvas = element('canvas', {
    width: width + pad * 2,
    height: top + tiers.reduce((sum, tier) => sum + height(tier) + gap, 0) + pad,
  });
  const ctx = canvas.getContext('2d');
  const write = (text, x, y, maxWidth, color, font = 18) => {
    ctx.fillStyle = color;
    ctx.font = `bold ${font}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y, maxWidth);
  };
  const box = (color, x, y, w, h) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };
  const border = (x, y, w, h, thickness = 1) => {
    ctx.strokeStyle = theme('--border');
    ctx.lineWidth = thickness;
    ctx.strokeRect(x, y, w, h);
  };

  box(theme('--bg'), 0, 0, canvas.width, canvas.height);
  write(title, canvas.width / 2, top / 2, width, theme('--text'), 32);

  let y = top;
  for (const tier of tiers) {
    box(theme('--tier-bg'), pad, y, width, height(tier));
    box(tier.color, pad, y, side, height(tier));
    box(theme('--border'), pad + side, y, line, height(tier));
    ctx.font = 'bold 28px system-ui, sans-serif';
    const font = Math.min(28, (28 * (side - 10)) / ctx.measureText(nameOf(tier)).width);
    write(nameOf(tier), pad + side / 2, y + height(tier) / 2, side - 10, textColor(tier.color), font);

    for (const [i, item] of tier.items.entries()) {
      const x = pad + side + line + (i % columns) * size;
      const itemY = y + Math.floor(i / columns) * size;

      const name = nameOf(item);
      const image = new Image();
      let loaded = false;
      if (item.img) {
        image.src = item.img;
        loaded = await image.decode().then(() => true, () => false);
      }

      if (!loaded) {
        box(theme('--item'), x, itemY, size, size);
        write(name, x + size / 2, itemY + size / 2, size - 8, theme('--text'));
      } else {
        // Recorta o centro da imagem em formato quadrado
        const crop = Math.min(image.width, image.height);
        ctx.drawImage(image, (image.width - crop) / 2, (image.height - crop) / 2, crop, crop, x, itemY, size, size);
        if (name) {
          box('#000000aa', x, itemY + size - 20, size, 20);
          write(name, x + size / 2, itemY + size - 10, size - 4, '#ffffff', 13);
        }
      }
      border(x, itemY, size, size);
    }
    border(pad, y, width, height(tier), 2);
    y += height(tier) + gap;
  }

  element('a', { href: canvas.toDataURL('image/png'), download: `${title || 'tier-list'}.png` }).click();
}

$('#title').oninput = (event) => {
  list().title = event.target.value;
  delete list().titleEn;
  dirty = true;
  renderTabs();
};

$('#add-tier').onclick = () => {
  list().tiers.push(newTier('Novo', '#cccccc', 'New'));
  change();
};

$('#duplicate').onclick = () => {
  const copy = structuredClone(list());
  [copy.pool, ...copy.tiers.map((tier) => tier.items)].flat().forEach((item) => (item.id = nextId++));
  openTab(copy);
};

$('#reset').onclick = () => {
  if (!confirm(t('confirmReset'))) return;
  lists[current] = newList();
  selectedId = null;
  change();
};

$('#download').onclick = download;

$('#theme').onclick = (event) => {
  const { theme } = event.target.dataset;
  if (!theme) return;
  document.documentElement.dataset.theme = theme;
  $('#theme').open = false;
};

$('#files').onchange = (event) => {
  addFiles(event.target.files);
  event.target.value = '';
};

$('#add-text').onclick = () => {
  const name = $('#text').value.trim();
  if (!name) return;
  $('#text').value = '';
  addItem(name);
};
$('#text').onkeydown = (event) => event.key === 'Enter' && $('#add-text').click();

$('#item-name').onchange = (event) => {
  const item = findItem(selectedId);
  if (!item) return;
  item.name = event.target.value;
  delete item.en;
  change();
};

$('#remove').onclick = () => {
  for (const zone of zones()) {
    const index = zone.findIndex((item) => item.id === selectedId);
    if (index >= 0) zone.splice(index, 1);
  }
  selectedId = null;
  change();
};

// Tela cheia: esconde os menus e usa o modo do navegador, quando existir
function setFullscreen(on) {
  document.body.classList.toggle('full', on);
  const button = $('#fullscreen');
  button.title = button.ariaLabel = t(on ? 'exitFull' : 'enterFull');
  document.querySelectorAll('.name').forEach(fitName);
}

$('#fullscreen').onclick = () => {
  const on = !document.body.classList.contains('full');
  setFullscreen(on);
  if (on) document.documentElement.requestFullscreen?.().catch(() => {});
  else if (document.fullscreenElement) document.exitFullscreen();
};

// Saída pela tecla Esc
document.onfullscreenchange = () => !document.fullscreenElement && setFullscreen(false);

// Copiar o item selecionado com Ctrl+C
const COPY_TYPE = 'text/tier-item';
const typing = (target) => target.isContentEditable || target.tagName === 'INPUT';

document.oncopy = (event) => {
  const item = findItem(selectedId);
  if (!item || typing(event.target)) return;
  event.clipboardData.setData(COPY_TYPE, JSON.stringify({ name: item.name, en: item.en, img: item.img }));
  event.preventDefault();
};

// Colar com Ctrl+V (item copiado ou imagem) e arrastar imagens do computador
document.onpaste = (event) => {
  const copied = event.clipboardData.getData(COPY_TYPE);
  if (copied && !typing(event.target)) {
    const { name, img, en } = JSON.parse(copied);
    return addItem(name, img, en);
  }
  addFiles(event.clipboardData.files);
};
document.ondragover = (event) => event.preventDefault();
document.ondrop = (event) => {
  event.preventDefault();
  if (!event.dataTransfer.getData('text/id')) addFiles(event.dataTransfer.files);
};

window.onbeforeunload = (event) => {
  if (dirty) event.preventDefault();
};

window.onresize = () => document.querySelectorAll('.name').forEach(fitName);

// Sai da tela inicial e mostra a tier list
function start(data) {
  lists = [data];
  $('#theme').before($('#language')); // o botão de idioma passa para o topo
  $('#home').hidden = true;
  for (const part of ['header', 'main', 'footer']) $(part).hidden = false;
  render();
}

$('#create').onclick = () => start(newList());

// Monta uma tier list pronta a partir dos dados do listas.json
function readyList({ titulo, titulo_en, pasta, itens }) {
  const data = newList();
  data.title = titulo;
  data.titleEn = titulo_en;
  data.pool = itens.map(({ nome, nome_en, imagem }) => ({
    id: nextId++,
    name: nome,
    en: nome_en,
    img: imagem ? `prontas/${pasta}/${imagem}` : null,
  }));
  return data;
}

// Abre em uma aba nova, sem perder as outras
function addTab(data) {
  openTab(data);
  $('#add-theme').open = false;
}

// Listas do listas.json (null se não foi possível carregar)
let readyData = [];

// Cria os botões das listas prontas, na tela inicial e no menu
function renderReady() {
  document.querySelectorAll('.ready').forEach((button) => button.remove());
  $('#ready').textContent = readyData ? '' : t('loadError');

  for (const ready of readyData || []) {
    const textContent = (lang === 'en' && ready.titulo_en) || ready.titulo;
    const home = element('button', { className: 'ready', textContent });
    home.onclick = () => start(readyList(ready));
    $('#ready').append(home);

    const menu = element('button', { className: 'ready', textContent });
    menu.onclick = () => addTab(readyList(ready));
    $('#add-theme div').append(menu);
  }
}

async function loadReady() {
  try {
    const response = await fetch('prontas/listas.json');
    if (!response.ok) throw new Error(response.status);
    readyData = await response.json();
  } catch {
    readyData = null;
  }
  renderReady();
}

// Troca o idioma do site inteiro
function setLanguage(choice) {
  lang = choice;
  document.documentElement.lang = lang === 'pt' ? 'pt-BR' : 'en';
  const each = (key, apply) => document.querySelectorAll(`[data-${key}]`).forEach(apply);
  each('i18n', (node) => (node.textContent = t(node.dataset.i18n)));
  each('i18n-placeholder', (node) => (node.placeholder = t(node.dataset.i18nPlaceholder)));
  each('i18n-label', (node) => (node.ariaLabel = t(node.dataset.i18nLabel)));
  renderReady();
  render();
  setFullscreen(document.body.classList.contains('full'));
}

$('#language').onclick = (event) => {
  const button = event.target.closest('[data-lang]');
  if (!button) return;
  setLanguage(button.dataset.lang);
  $('#language').open = false;
};

$('#add-blank').onclick = () => addTab(newList());
loadReady();