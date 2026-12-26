// A very small DOM helper. The app builds its pages with plain elements, so every screen is
// real markup driven by the engine, never a picture of one.

/**
 * Builds an element and fills it.
 * @param {string} tag the tag name, like 'div' or 'button'
 * @param {Object} [props] the properties: `class`, `text`, `html`, `attrs`, `on` (event handlers) and anything else is set as a property
 * @param {...(Node|string|number|null|undefined|Array)} children the children to append
 * @returns {HTMLElement} the element
 */
export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props ?? {})) {
    if (value === undefined || value === null) continue;
    if (key === 'class') node.className = value;
    else if (key === 'text') node.textContent = String(value);
    else if (key === 'on') {
      for (const [event, handler] of Object.entries(value)) node.addEventListener(event, handler);
    } else if (key === 'attrs') {
      for (const [name, val] of Object.entries(value)) {
        if (val === undefined || val === null || val === false) continue;
        node.setAttribute(name, val === true ? '' : String(val));
      }
    } else {
      node[key] = value;
    }
  }
  append(node, children);
  return node;
}

/**
 * Appends children to a node: strings and numbers become text, arrays are flattened, and null
 * and undefined are skipped.
 * @param {Node} node the node to fill
 * @param {...any} children the children to append
 * @returns {Node} the node
 */
export function append(node, children) {
  for (const child of children) {
    if (child === null || child === undefined || child === false) continue;
    if (Array.isArray(child)) append(node, child);
    else if (child instanceof Node) node.appendChild(child);
    else node.appendChild(document.createTextNode(String(child)));
  }
  return node;
}

/**
 * Empties an element.
 * @param {HTMLElement} node the element to empty
 * @returns {HTMLElement} the element
 */
export function clear(node) {
  while (node.firstChild) node.removeChild(node.firstChild);
  return node;
}

/**
 * A labelled select box over a list of choices.
 * @param {Array<{value: string, label: string}>} choices the choices
 * @param {string} value the value it starts on
 * @param {(value: string) => void} onChange what to do when the value changes
 * @param {string} [id] the element's id
 * @returns {HTMLSelectElement} the select
 */
export function select(choices, value, onChange, id) {
  const node = el('select', { id, on: { change: () => onChange(node.value) } });
  for (const choice of choices) {
    const option = el('option', { value: choice.value, text: choice.label });
    if (choice.value === value) option.selected = true;
    node.appendChild(option);
  }
  return node;
}

/**
 * A labelled number field.
 * @param {number} value the value it starts on
 * @param {(value: number) => void} onChange what to do when the value changes
 * @param {string} [id] the element's id
 * @returns {HTMLInputElement} the field
 */
export function numberField(value, onChange, id) {
  const node = el('input', {
    id,
    type: 'number',
    value: String(value),
    min: '0',
    step: '1',
    on: { change: () => onChange(Number.parseInt(node.value, 10) || 0) },
  });
  return node;
}

/**
 * A button.
 * @param {string} label the label
 * @param {() => void} onClick what to do when it is pressed
 * @param {string} [className] the class
 * @returns {HTMLButtonElement} the button
 */
export function button(label, onClick, className = '') {
  return el('button', { type: 'button', class: className, text: label, on: { click: onClick } });
}
