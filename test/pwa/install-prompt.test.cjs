const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const vm = require('node:vm');

const script = readFileSync(require.resolve('../../web/club-install.js'), 'utf8');

function installer() {
  const events = {};
  const button = {hidden: true, addEventListener(name, handler) { events[name] = handler; }};
  const status = {textContent: ''};
  const elements = {install: button, 'install-status': status};
  vm.runInNewContext(script, {
    document: {getElementById: id => elements[id], querySelectorAll: () => []},
    navigator: {userAgent: 'Android'},
    window: {
      matchMedia: () => ({matches: false}),
      addEventListener(name, handler) { events[name] = handler; },
    },
  });
  function offer(prompt) {
    events.beforeinstallprompt({preventDefault() {}, prompt});
    assert.equal(button.hidden, false);
  }
  return {events, button, status, offer};
}

test('dismissal or failure leaves manual steps and allows a fresh offer', async () => {
  for (const prompt of [async () => ({outcome: 'dismissed'}), async () => { throw Error(); }]) {
    const {button, events, status, offer} = installer();
    offer(prompt);
    await events.click();
    assert.equal(button.hidden, true);
    assert.match(status.textContent, /below/);
    offer(async () => ({outcome: 'accepted'}));
    assert.equal(status.textContent, '');
    await events.click();
    assert.match(status.textContent, /Check your home screen/);
  }
});

test('a late prompt response cannot undo the installed state', async () => {
  const {button, events, status, offer} = installer();
  let resolve;
  offer(() => new Promise(done => { resolve = done; }));
  const pending = events.click();
  events.appinstalled();
  resolve({outcome: 'accepted'});
  await pending;
  assert.equal(button.hidden, true);
  assert.match(status.textContent, /^Installed/);
});
