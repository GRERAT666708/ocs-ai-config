import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const HTML_PATH = path.resolve(__dirname, '..', 'index.html');
const html = fs.readFileSync(HTML_PATH, 'utf8');

function extractScriptById(id) {
  const re = new RegExp(`<script[^>]*id="${id}"[^>]*>([\\s\\S]*?)<\\/script>`);
  const m = html.match(re);
  assert.ok(m, `Missing <script id="${id}"> in index.html`);
  return m[1].trim();
}

function extractMainScript() {
  const matches = [...html.matchAll(/<script>\s*([\s\S]*?)<\/script>/g)];
  assert.ok(matches.length >= 1, 'Missing main inline <script> in index.html');
  return matches[matches.length - 1][1];
}

const messagesSrc = extractScriptById('tpl-messages');
const messagesTextSrc = extractScriptById('tpl-messages-text');
const handlerSrc = extractScriptById('tpl-handler');
const mainScriptSrc = extractMainScript();

const buildMessages = new Function(messagesSrc)();
const buildMessagesText = new Function(messagesTextSrc)();
const parseResponse = new Function(handlerSrc)();

test('main script compiles cleanly in a JS engine', () => {
  assert.doesNotThrow(() => new vm.Script(mainScriptSrc));
});

test('tpl-messages-text builds correct user/system messages across question types', () => {
  const cases = [
    { type: 'single', label: '单选题', title: '首都', options: 'A. 上海\nB. 北京' },
    { type: 'multiple', label: '多选题', title: '直辖市', options: 'A. 北京\nC. 上海' },
    { type: 'judgement', label: '判断题', title: '光速比声速快', options: '' },
    { type: 'completion', label: '填空题', title: '缩写作答', options: '' }
  ];

  for (const c of cases) {
    const msgs = buildMessagesText(c);
    assert.equal(msgs.length, 2);
    assert.equal(msgs[0].role, 'system');
    assert.equal(msgs[1].role, 'user');
    assert.equal(typeof msgs[1].content, 'string');
    assert.ok(msgs[1].content.includes(`题型：${c.label}`));
    assert.ok(msgs[1].content.includes(`题目：${c.title}`));
    if (c.options) {
      assert.ok(msgs[1].content.includes('选项：'));
    } else {
      assert.ok(!msgs[1].content.includes('选项：'));
    }
  }
});

test('tpl-messages attaches multimodal images and prefers suggestion_title/options', () => {
  const msgs = buildMessages({
    type: 'single',
    title: '原始标题',
    suggestion_title: '优化标题 [图片1]',
    options: '原始选项',
    suggestion_options: 'A. 10\nB. 14',
    images: ['data:image/png;base64,AAA', '   ', null]
  });

  assert.equal(msgs.length, 2);
  assert.ok(Array.isArray(msgs[1].content));
  assert.equal(msgs[1].content.length, 2);
  assert.equal(msgs[1].content[0].type, 'text');
  assert.ok(msgs[1].content[0].text.includes('优化标题 [图片1]'));
  assert.ok(msgs[1].content[0].text.includes('A. 10\nB. 14'));
  assert.deepEqual(msgs[1].content[1], {
    type: 'image_url',
    image_url: { url: 'data:image/png;base64,AAA' }
  });

  const noImgMsgs = buildMessages({ type: 'single', title: '纯文题', options: '', images: [] });
  assert.equal(typeof noImgMsgs[1].content, 'string');
});

test('tpl-handler parses single, multiple, judgement, and completion answers accurately', () => {
  const wrap = (content) => ({ choices: [{ message: { content } }] });

  assert.deepEqual(parseResponse(wrap('B')), [undefined, 'B']);
  assert.deepEqual(parseResponse(wrap('```text\n答案：A\n```')), [undefined, 'A']);
  assert.deepEqual(parseResponse(wrap('**A#C**')), [undefined, 'A#C']);
  assert.deepEqual(parseResponse(wrap('a, c')), [undefined, 'A#C']);
  assert.deepEqual(parseResponse(wrap('Ａ、Ｃ')), [undefined, 'A#C']);
  assert.deepEqual(parseResponse(wrap('A. 北京\nC. 上海')), [undefined, 'A#C']);
  assert.deepEqual(parseResponse(wrap('B. 北京')), [undefined, 'B']);
  assert.deepEqual(parseResponse(wrap('正确')), [undefined, '正确']);

  // Regression: English fill-in-the-blank words using A-G letters must NOT be split into #
  assert.deepEqual(parseResponse(wrap('CAD')), [undefined, 'CAD']);
  assert.deepEqual(parseResponse(wrap('FACE')), [undefined, 'FACE']);
  assert.deepEqual(parseResponse(wrap('Cafe')), [undefined, 'Cafe']);
  assert.deepEqual(parseResponse(wrap('face')), [undefined, 'face']);
  assert.deepEqual(parseResponse(wrap('f(x)')), [undefined, 'f(x)']);
  assert.deepEqual(parseResponse(wrap('标准答案')), [undefined, '标准答案']);
  assert.deepEqual(parseResponse(wrap('C. elegans')), [undefined, 'C. elegans']);
});

test('tpl-handler strips thinking blocks and returns undefined for uncertain answers', () => {
  const wrap = (content) => ({ choices: [{ message: { content } }] });

  assert.deepEqual(parseResponse(wrap('<think>内部推理过程</think>\nA#D')), [undefined, 'A#D']);
  assert.equal(parseResponse(wrap('无法确定')), undefined);
  assert.equal(parseResponse(wrap('无法确定。')), undefined);
  assert.equal(parseResponse(wrap('不确定')), undefined);
  assert.deepEqual(parseResponse(wrap('<think>只有未闭合思考')), ['AI 题库返回内容为空', undefined]);
});

test('tpl-handler handles API errors cleanly without hardcoded DeepSeek branding', () => {
  assert.ok(!handlerSrc.includes('DeepSeek'));

  const nullRes = parseResponse(null);
  assert.equal(nullRes[1], undefined);
  assert.ok(nullRes[0].includes('无响应'));

  const errRes = parseResponse({ error: { message: 'invalid api key' } });
  assert.equal(errRes[1], undefined);
  assert.ok(errRes[0].includes('invalid api key'));

  const emptyRes = parseResponse({ choices: [{ message: { content: '' } }] });
  assert.equal(emptyRes[1], undefined);
  assert.ok(emptyRes[0].includes('为空'));
});

test('UI script generates valid OCS AnswererWrapper JSON and isolates provider presets', () => {
  const elements = new Map();
  const makeEl = (id, initial = {}) => {
    const obj = {
      id,
      value: '',
      checked: false,
      disabled: false,
      type: 'text',
      innerHTML: '',
      textContent: '',
      className: '',
      classList: {
        _set: new Set(),
        toggle(cls, force) {
          if (force === undefined) {
            if (this._set.has(cls)) this._set.delete(cls);
            else this._set.add(cls);
          } else if (force) this._set.add(cls);
          else this._set.delete(cls);
        },
        add(cls) { this._set.add(cls); },
        remove(cls) { this._set.delete(cls); }
      },
      listeners: {},
      addEventListener(evt, fn) {
        this.listeners[evt] = this.listeners[evt] || [];
        this.listeners[evt].push(fn);
      },
      dispatch(evt, extraEvt = {}) {
        for (const fn of this.listeners[evt] || []) fn({ target: this, ...extraEvt });
      },
      focus() {},
      querySelectorAll() { return []; },
      getAttribute() { return ''; },
      ...initial
    };
    elements.set(id, obj);
    return obj;
  };

  const ids = [
    'provider', 'providerHint', 'apiKey', 'keyLabel', 'toggleKey', 'name',
    'model', 'modelList', 'modelHint', 'vision', 'visionHint', 'extra',
    'extraHint', 'url', 'typeHint', 'maxTokens', 'sendTemp', 'temp',
    'tempVal', 'tempHint', 'preview', 'sizeInfo', 'modelPill', 'stepName',
    'caseTabs', 'testBox', 'testBtn', 'copyBtn', 'dlBtn', 'keyHint', 'toast'
  ];
  for (const id of ids) makeEl(id);

  // Add raw text sources for tpl-* elements
  elements.get('tpl-messages') || makeEl('tpl-messages', { textContent: messagesSrc });
  elements.get('tpl-messages-text') || makeEl('tpl-messages-text', { textContent: messagesTextSrc });
  elements.get('tpl-handler') || makeEl('tpl-handler', { textContent: handlerSrc });

  const radios = [
    makeEl('radio-fetch', { value: 'fetch', checked: true }),
    makeEl('radio-gm', { value: 'GM_xmlhttpRequest', checked: false })
  ];

  const storage = new Map();
  const sandbox = {
    URL,
    Blob: class { constructor(parts) { this.size = Buffer.byteLength(parts.join('')); } },
    performance: { now: () => 100 },
    setTimeout,
    clearTimeout,
    localStorage: {
      getItem: (k) => (storage.has(k) ? storage.get(k) : null),
      setItem: (k, v) => storage.set(k, String(v))
    },
    document: {
      getElementById: (id) => elements.get(id) || makeEl(id),
      querySelector: (sel) => {
        if (sel === 'input[name="reqType"]:checked') return radios.find((r) => r.checked) || null;
        const m = sel.match(/input\[name="reqType"\]\[value="([^"]+)"\]/);
        if (m) return radios.find((r) => r.value === m[1]) || null;
        return null;
      },
      querySelectorAll: (sel) => (sel === 'input[name="reqType"]' ? radios : []),
      createElement: () => ({
        getContext: () => null,
        setAttribute() {},
        style: {},
        click() {},
        remove() {}
      }),
      body: { appendChild() {}, removeChild() {} }
    },
    window: { isSecureContext: false },
    navigator: {},
    fetch: async () => ({ ok: true, text: async () => '{}' }),
    AbortController
  };
  sandbox.globalThis = sandbox;

  vm.runInNewContext(mainScriptSrc, sandbox);

  const decodePreview = () => {
    const raw = elements.get('preview').innerHTML
      .replace(/<[^>]+>/g, '')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&amp;/g, '&');
    return JSON.parse(raw);
  };

  // Default: DeepSeek
  const dsCfg = decodePreview();
  assert.equal(dsCfg.length, 1);
  assert.equal(dsCfg[0].url, 'https://api.deepseek.com/chat/completions');
  assert.equal(dsCfg[0].data.model, 'deepseek-flash');
  assert.deepEqual(dsCfg[0].data.thinking, { type: 'disabled' });
  assert.equal(dsCfg[0].data.temperature, 0);
  assert.equal(typeof dsCfg[0].data.messages.handler, 'string');
  assert.equal(typeof dsCfg[0].handler, 'string');

  // Switch to Kimi: should omit temperature and default reasoning_effort: low
  elements.get('provider').value = 'kimi';
  elements.get('provider').dispatch('change');
  const kimiCfg = decodePreview();
  assert.equal(kimiCfg[0].url, 'https://api.moonshot.cn/v1/chat/completions');
  assert.equal(kimiCfg[0].data.model, 'kimi-k3.1-pro');
  assert.equal(kimiCfg[0].data.reasoning_effort, 'low');
  assert.equal('temperature' in kimiCfg[0].data, false);
  assert.equal(kimiCfg[0].data.max_tokens, 2048);

  // Switch to Qwen: should have enable_thinking: false
  elements.get('provider').value = 'qwen';
  elements.get('provider').dispatch('change');
  const qwenCfg = decodePreview();
  assert.equal(qwenCfg[0].data.model, 'qwen3.8-max');
  assert.equal(qwenCfg[0].data.enable_thinking, false);
  assert.equal(qwenCfg[0].data.temperature, 0);

  // Switch back to DeepSeek: DeepSeek state should still be intact
  elements.get('provider').value = 'deepseek';
  elements.get('provider').dispatch('change');
  const dsCfg2 = decodePreview();
  assert.equal(dsCfg2[0].data.model, 'deepseek-flash');
  assert.deepEqual(dsCfg2[0].data.thinking, { type: 'disabled' });
});
