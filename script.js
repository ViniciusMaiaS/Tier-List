const $ = (selector) => document.querySelector(selector);
const TYPES = ['image/jpeg', 'image/png', 'image/webp'];

let nextId = 1;
let selectedId = null;
let dirty = false;

const newTier = (name, color) => ({ id: nextId++, name, color, items: [] });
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

function addItem(name, img = null) {
  list().pool.push({ id: nextId++, name, img });
  change();
}

function addFiles(files) {
  for (const file of files) {
    if (!TYPES.includes(file.type)) {
      alert(`${file.name}: use apenas JPG, PNG ou WebP.`);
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
  });

  if (item.img) {
    node.append(element('img', { src: item.img, alt: item.name, draggable: false }));
    if (item.name) node.append(element('span', { className: 'caption', textContent: item.name }));
  } else {
    node.textContent = item.name;
  }

  node.onclick = (event) => {
    event.stopPropagation();
    if (selectedId && selectedId !== item.id) return move(selectedId, zone, item.id);
    selectedId = selectedId === item.id ? null : item.id;
    render();
  };
  node.onkeydown = (event) => event.key === 'Enter' && node.click();
  node.ondragstart = (event) => event.dataTransfer.setData('text/id', item.id);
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

  const name = element('input', { className: 'name', value: tier.name, ariaLabel: 'Nome do nível' });
  name.oninput = () => { tier.name = name.value; dirty = true; };

  const color = element('input', { type: 'color', value: tier.color, title: 'Cor do nível' });
  color.onchange = () => { tier.color = color.value; change(); };

  const up = element('button', { textContent: '↑', title: 'Subir nível', disabled: index === 0 });
  up.onclick = () => {
    [tiers[index - 1], tiers[index]] = [tier, tiers[index - 1]];
    change();
  };

  const remove = element('button', { textContent: '✕', title: 'Apagar nível' });
  remove.onclick = () => {
    list().pool.push(...tier.items);
    tiers.splice(index, 1);
    change();
  };

  const label = element('div', { className: 'label' }, name, element('div', {}, color, up, remove));
  label.style.background = tier.color;
  label.style.color = textColor(tier.color);

  const items = element('div', { className: 'items' });
  setupZone(items, tier.items);
  return element('div', { className: 'tier' }, label, items);
}

function renderTabs() {
  const tabs = lists.map((data, index) => {
    const tab = element('button', {
      className: index === current ? 'tab active' : 'tab',
      textContent: data.title || `Tier list ${index + 1}`,
    });
    tab.onclick = () => { current = index; selectedId = null; render(); };
    return tab;
  });

  const add = element('button', { textContent: '+', title: 'Nova aba' });
  add.onclick = () => openTab(newList());

  const close = element('button', { textContent: 'Fechar aba', hidden: lists.length === 1 });
  close.onclick = () => {
    if (!confirm('Fechar esta aba? O conteúdo será perdido.')) return;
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
  $('#title').value = list().title;
  $('#tiers').replaceChildren(...list().tiers.map(tierElement));
  setupZone($('#pool'), list().pool);

  const item = findItem(selectedId);
  $('#selected').hidden = !item;
  $('#item-name').value = item ? item.name : '';
}

// Texto preto ou branco, conforme o fundo
function textColor(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return r * 0.299 + g * 0.587 + b * 0.114 > 140 ? '#000000' : '#ffffff';
}

async function download() {
  const { title, tiers } = list();
  const size = 100, side = 140, top = 70, columns = 8;
  const height = (tier) => Math.max(1, Math.ceil(tier.items.length / columns)) * size;

  const canvas = element('canvas', {
    width: side + columns * size,
    height: top + tiers.reduce((sum, tier) => sum + height(tier), 0),
  });
  const ctx = canvas.getContext('2d');
  const write = (text, x, y, width, color, font = 18) => {
    ctx.fillStyle = color;
    ctx.font = `bold ${font}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y, width);
  };
  const box = (color, x, y, w, h) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };

  box('#ffffff', 0, 0, canvas.width, canvas.height);
  write(title, canvas.width / 2, top / 2, canvas.width - 20, '#000000', 32);

  let y = top;
  for (const tier of tiers) {
    box(tier.color, 0, y, side, height(tier));
    write(tier.name, side / 2, y + height(tier) / 2, side - 10, textColor(tier.color), 28);

    for (const [i, item] of tier.items.entries()) {
      const x = side + (i % columns) * size;
      const itemY = y + Math.floor(i / columns) * size;

      if (!item.img) {
        write(item.name, x + size / 2, itemY + size / 2, size - 8, '#000000');
        continue;
      }
      const image = new Image();
      image.src = item.img;
      await image.decode();
      // Recorta o centro da imagem em formato quadrado
      const crop = Math.min(image.width, image.height);
      ctx.drawImage(image, (image.width - crop) / 2, (image.height - crop) / 2, crop, crop, x, itemY, size, size);
      if (item.name) {
        box('#000000aa', x, itemY + size - 20, size, 20);
        write(item.name, x + size / 2, itemY + size - 10, size - 4, '#ffffff', 13);
      }
    }
    box('#888888', 0, y, canvas.width, 1);
    y += height(tier);
  }

  element('a', { href: canvas.toDataURL('image/png'), download: `${title || 'tier-list'}.png` }).click();
}

$('#title').oninput = (event) => {
  list().title = event.target.value;
  dirty = true;
  renderTabs();
};

$('#add-tier').onclick = () => {
  list().tiers.push(newTier('Novo', '#cccccc'));
  change();
};

$('#duplicate').onclick = () => {
  const copy = structuredClone(list());
  [copy.pool, ...copy.tiers.map((tier) => tier.items)].flat().forEach((item) => (item.id = nextId++));
  openTab(copy);
};

$('#reset').onclick = () => {
  if (!confirm('Recomeçar esta tier list? Tudo nela será apagado.')) return;
  lists[current] = newList();
  selectedId = null;
  change();
};

$('#download').onclick = download;

$('#theme').oninput = (event) => {
  const color = event.target.value;
  document.documentElement.style.setProperty('--bg', color);
  document.documentElement.style.setProperty('--fg', textColor(color));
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

// Colar e arrastar imagens do computador
document.onpaste = (event) => addFiles(event.clipboardData.files);
document.ondragover = (event) => event.preventDefault();
document.ondrop = (event) => {
  event.preventDefault();
  if (!event.dataTransfer.getData('text/id')) addFiles(event.dataTransfer.files);
};

window.onbeforeunload = (event) => {
  if (dirty) event.preventDefault();
};

render();