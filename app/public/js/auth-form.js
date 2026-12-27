// Live checks for the login and sign-up forms, plus the show-password buttons.
// The server repeats every check, so the forms also work without JavaScript.
import { PASSWORD_RULES, validate } from './auth-rules.js';

for (const form of document.querySelectorAll('form[data-validate]')) {
  const inputs = [...form.querySelectorAll('input[name]')];
  const check = () => validate(form.dataset.validate, Object.fromEntries(new FormData(form)));

  const show = (input, message = '') => {
    const box = document.getElementById(`${input.name}-error`);
    box.textContent = message;
    box.hidden = !message;
    if (message) input.setAttribute('aria-invalid', 'true');
    else input.removeAttribute('aria-invalid');
  };

  // An error that appears while a button is being pressed would move the button
  // away from the pointer and lose the click, so blur checks wait in that case.
  let pressing = false;
  document.addEventListener('pointerdown', (e) => { pressing = Boolean(e.target.closest('a, button')); });
  for (const type of ['pointerup', 'pointercancel']) document.addEventListener(type, () => { pressing = false; });

  const updateRules = () => {
    for (const rule of PASSWORD_RULES) {
      form.querySelector(`[data-rule="${rule.id}"]`)?.classList.toggle('ok', rule.test(form.elements.password.value));
    }
  };

  for (const input of inputs) {
    // Empty fields are only reported on submit.
    input.addEventListener('blur', () => {
      if (input.value && !pressing) show(input, check()[input.name]);
    });
    // While typing, an error that is already visible is updated or cleared.
    input.addEventListener('input', () => {
      updateRules();
      const errors = check();
      for (const other of inputs) {
        if (other.hasAttribute('aria-invalid')) show(other, errors[other.name]);
      }
    });
  }

  form.addEventListener('submit', (e) => {
    const errors = check();
    for (const input of inputs) show(input, errors[input.name]);
    const first = inputs.find((input) => errors[input.name]);
    if (first) {
      e.preventDefault();
      first.focus();
    }
  });
  updateRules();
}

for (const button of document.querySelectorAll('[data-reveal]')) {
  button.addEventListener('click', () => {
    const input = document.getElementById(button.dataset.reveal);
    const visible = input.type === 'password';
    input.type = visible ? 'text' : 'password';
    button.setAttribute('aria-pressed', String(visible));
    button.setAttribute('aria-label', visible ? 'Şifreyi gizle' : 'Şifreyi göster');
  });
}
