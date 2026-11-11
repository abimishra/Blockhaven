import './inventory.css';

let inventorySequence = 0;

/** Creates a self-contained material picker; the caller owns game state. */
export function createInventory({ blocks, onSelect, onOpenChange }) {
  const prefix = `inventory-${++inventorySequence}`;
  const materials = blocks.flatMap((block, id) => {
    if (!block || block.inventory === false) return [];
    const category = block.category?.trim() || 'Other';
    return [{ ...block, id, category, categoryKey: category.toLowerCase() }];
  });
  const categories = new Map(materials.map(block => [block.categoryKey, block.category]));
  const buttons = new Map();
  let activeCategory = null;
  let selectedId = null;
  let opened = false;
  let previousFocus = null;

  const dialog = document.createElement('dialog');
  dialog.className = 'inventory-overlay';
  dialog.hidden = true;
  dialog.setAttribute('aria-labelledby', `${prefix}-title`);
  dialog.setAttribute('aria-describedby', `${prefix}-description`);
  dialog.setAttribute('aria-modal', 'true');
  dialog.innerHTML = `
    <div class="inventory-panel">
      <header class="inventory-header">
        <div>
          <p class="inventory-eyebrow">YOUR CREATIVE PALETTE</p>
          <h2 class="inventory-title" id="${prefix}-title">Building blocks</h2>
        </div>
        <button class="inventory-close" type="button" autofocus>Close <span aria-hidden="true">×</span></button>
        <p class="inventory-description" id="${prefix}-description">Choose a block for your selected quick slot</p>
      </header>
      <div class="inventory-tools">
        <label class="inventory-search-label" for="${prefix}-search">Find a material</label>
        <input class="inventory-search" id="${prefix}-search" type="search"
          placeholder="Search blocks or categories…" autocomplete="off" spellcheck="false">
        <div class="inventory-categories" role="group" aria-label="Material categories"></div>
        <p class="inventory-count" role="status" aria-live="polite" aria-atomic="true"></p>
      </div>
      <div class="inventory-results">
        <div class="inventory-grid" role="group" aria-label="Materials"></div>
        <div class="inventory-empty" hidden>
          <p>No matching materials.</p>
          <p class="inventory-empty-hint">Try another name or start with all blocks.</p>
          <button class="inventory-clear" type="button">Clear search &amp; filters</button>
        </div>
      </div>
      <footer class="inventory-footer">Tap a material to choose it. <span>Esc to close.</span></footer>
    </div>`;
  document.body.append(dialog);

  const search = dialog.querySelector('.inventory-search');
  const categoryList = dialog.querySelector('.inventory-categories');
  const count = dialog.querySelector('.inventory-count');
  const grid = dialog.querySelector('.inventory-grid');
  const results = dialog.querySelector('.inventory-results');
  const empty = dialog.querySelector('.inventory-empty');
  const closeButton = dialog.querySelector('.inventory-close');
  const categoryButtons = new Map();

  function filter() {
    const query = search.value.trim().toLowerCase();
    let visible = 0;
    for (const material of materials) {
      const matches = (activeCategory === null || material.categoryKey === activeCategory)
        && `${material.name} ${material.category}`.toLowerCase().includes(query);
      buttons.get(material.id).hidden = !matches;
      if (matches) visible++;
    }
    for (const [key, button] of categoryButtons) {
      button.setAttribute('aria-pressed', String(key === activeCategory));
    }
    count.textContent = `${visible} of ${materials.length} materials`;
    empty.hidden = visible !== 0;
    grid.hidden = visible === 0;
    results.scrollTop = 0;
  }

  for (const [key, label] of [[null, 'All'], ...categories]) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'inventory-category';
    button.textContent = label;
    button.addEventListener('click', () => {
      activeCategory = key;
      filter();
    });
    categoryButtons.set(key, button);
    categoryList.append(button);
  }

  for (const material of materials) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'inventory-material';
    button.setAttribute('aria-label', `${material.name}, ${material.category}`);
    button.setAttribute('aria-pressed', 'false');
    const swatch = document.createElement('span');
    swatch.className = 'inventory-swatch';
    swatch.setAttribute('aria-hidden', 'true');
    swatch.style.setProperty('--inventory-color', material.color);
    const texture = `${material.name} ${material.category}`.toLowerCase();
    const pattern = /glass/.test(texture) ? 'glass'
      : /door/.test(texture) ? 'door'
        : /brick/.test(texture) ? 'brick'
          : /wood|timber|plank|log/.test(texture) ? 'wood'
            : /grass|leaves|foliage/.test(texture) ? 'leaf' : 'stone';
    swatch.classList.add(`inventory-swatch-${pattern}`);
    const name = document.createElement('span');
    name.className = 'inventory-material-name';
    name.textContent = material.name;
    const category = document.createElement('span');
    category.className = 'inventory-material-category';
    category.textContent = material.category;
    const selected = document.createElement('span');
    selected.className = 'inventory-selected';
    selected.textContent = '✓ Selected';
    selected.setAttribute('aria-hidden', 'true');
    button.append(swatch, name, category, selected);
    button.addEventListener('click', () => {
      select(material.id);
      onSelect(material.id);
      close();
    });
    buttons.set(material.id, button);
    grid.append(button);
  }

  function select(id) {
    selectedId = buttons.has(id) ? id : null;
    for (const [blockId, button] of buttons) {
      button.setAttribute('aria-pressed', String(blockId === selectedId));
    }
  }

  function open() {
    if (opened) return;
    previousFocus = document.activeElement;
    dialog.hidden = false;
    dialog.showModal();
    opened = true;
    filter();
    const focusTarget = window.matchMedia('(pointer: fine)').matches ? search : closeButton;
    focusTarget.focus({ preventScroll: true });
    onOpenChange(true);
  }

  function close() {
    if (!opened) return;
    opened = false;
    dialog.close();
    dialog.hidden = true;
    if (previousFocus?.isConnected && typeof previousFocus.focus === 'function') {
      previousFocus.focus({ preventScroll: true });
    }
    previousFocus = null;
    onOpenChange(false);
  }

  closeButton.addEventListener('click', close);
  search.addEventListener('input', filter);
  dialog.querySelector('.inventory-clear').addEventListener('click', () => {
    search.value = '';
    activeCategory = null;
    filter();
    (window.matchMedia('(pointer: fine)').matches ? search : closeButton).focus({ preventScroll: true });
  });
  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    event.stopPropagation();
    close();
  });
  dialog.addEventListener('keydown', event => {
    event.stopPropagation();
    if (event.key === 'Escape') {
      event.preventDefault();
      close();
    } else if (event.key === 'Tab') {
      const focusable = [...dialog.querySelectorAll('button, input')]
        .filter(element => !element.disabled && element.getClientRects().length > 0);
      const first = focusable[0];
      const last = focusable.at(-1);
      if (event.shiftKey && (document.activeElement === first || document.activeElement === dialog)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || document.activeElement === dialog)) {
        event.preventDefault();
        first.focus();
      }
    }
  });
  for (const type of ['keyup', 'keypress', 'pointerdown', 'pointermove', 'pointerup',
    'pointercancel', 'mousedown', 'mousemove', 'mouseup', 'click', 'dblclick',
    'touchstart', 'touchmove', 'touchend', 'touchcancel', 'wheel', 'input']) {
    dialog.addEventListener(type, event => event.stopPropagation());
  }
  dialog.addEventListener('contextmenu', event => {
    event.preventDefault();
    event.stopPropagation();
  });
  filter();

  return { open, close, isOpen: () => opened, select };
}
