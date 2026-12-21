import { tr } from "./langue.js";
const form = document.querySelector("#beta-form");
const fields = form.querySelector("fieldset"),
  email = form.querySelector("#beta-email");
const feedback = form.querySelector("#beta-email-erreur"),
  failure = form.querySelector("#beta-etat");
const send = form.querySelector("[type=submit]"),
  label = send.querySelector("span");
const done = form.querySelector("#beta-merci"),
  submitLabel = label.textContent;
const motion = matchMedia("(prefers-reduced-motion: reduce)");
const accepted = /^[a-z0-9._%+-]{1,64}@[a-z0-9-]{1,63}(\.[a-z0-9-]{1,63})*\.[a-z]{2,40}$/i;
const windows = /Windows/i.test(navigator.userAgent);
const valid = () => !email.validity.typeMismatch && accepted.test(email.value.trim());
form.noValidate = true;
if (!windows) document.querySelector("[data-store-link]").hidden = true;

function validate() {
  const value = email.value.trim();
  let error = "";
  if (!value)
    error = tr(
      "Indiquez l’adresse de votre compte Microsoft personnel.",
      "Enter your personal Microsoft account address.",
    );
  else if (!valid())
    error =
      /[^a-z0-9._%+@-]/i.test(value) && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value)
        ? tr(
            "Cette adresse contient un caractère non accepté. Vérifiez l’adresse de votre compte Microsoft.",
            "This address contains an unsupported character. Check your Microsoft account address.",
          )
        : tr(
            "Saisissez une adresse complète, par exemple prenom@outlook.fr.",
            "Enter a complete email address, for example name@outlook.com.",
          );
  email.setAttribute("aria-invalid", String(!!error));
  email.setAttribute("aria-describedby", error ? feedback.id : "beta-email-aide");
  feedback.hidden = !error;
  feedback.textContent = error;
  return !error;
}
function busy(on) {
  send.setAttribute("aria-disabled", String(on));
  label.textContent = on ? tr("Vérification…", "Sending…") : submitLabel;
  for (const input of fields.querySelectorAll("input:not([type=hidden])")) input.readOnly = on;
}
function complete() {
  const inside = fields.contains(document.activeElement);
  fields.disabled = true;
  done.hidden = false;

  for (const input of fields.querySelectorAll("input:not([type=hidden])")) input.value = "";
  if (!motion.matches)
    done.animate(
      [
        { opacity: 0, transform: "translateY(6px)" },
        { opacity: 1, transform: "none" },
      ],
      { duration: 260, easing: "ease-out" },
    );
  if (inside) done.focus();
}
email.addEventListener("blur", () => {
  if (email.value.trim()) validate();
});
email.addEventListener("input", () => {
  if (email.getAttribute("aria-invalid") === "true" && valid()) validate();
});
form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (fields.disabled || send.disabled || send.getAttribute("aria-disabled") === "true")
    return;
  failure.textContent = "";
  if (!validate()) {
    email.focus();
    return;
  }
  busy(true);

  try {
    const response = await fetch(form.action, {
      method: "POST",
      headers: { Accept: "application/json" },
      body: new URLSearchParams(new FormData(form)),
    });
    if (response.status === 429) {
      failure.textContent = tr(
        "Trop de demandes depuis cette connexion. Réessayez dans dix minutes.",
        "Too many requests from this connection. Try again in ten minutes.",
      );
      return;
    }
    if (!response.ok || !(await response.json()).ok) throw new Error("Rejected");
    complete();
  } catch {
    failure.textContent = tr(
      "La demande n’a pas pu être envoyée. Réessayez dans un instant.",
      "Your request could not be sent. Please try again in a moment.",
    );
  } finally {
    busy(false);
  }
});
form.addEventListener("reset", () => {
  fields.disabled = false;
  done.hidden = feedback.hidden = true;
  failure.textContent = "";
  email.removeAttribute("aria-invalid");
  email.setAttribute("aria-describedby", "beta-email-aide");
  email.focus();
});
