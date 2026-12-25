(() => {
  "use strict";

  // Paste your n8n Production webhook URL here. It must start with https://
  // This value is public: anyone can read it in the deployed site.
  const WEBHOOK_URL = "https://bashempire1792.app.n8n.cloud/webhook/bash-empire-intake";
  const TIMEOUT_MS = 15000;

  /* ---------- Chapter switcher ---------- */
  const hero = document.querySelector(".hero");
  const tabs = [...document.querySelectorAll('[role="tab"]')];

  function selectTab(tab) {
    tabs.forEach(t => {
      const on = t === tab;
      t.setAttribute("aria-selected", String(on));
      t.tabIndex = on ? 0 : -1;
      document.getElementById(t.getAttribute("aria-controls")).hidden = !on;
    });
    hero.dataset.chapter = tab.dataset.chapter;
  }

  tabs.forEach((tab, i) => {
    tab.addEventListener("click", () => selectTab(tab));
    tab.addEventListener("keydown", event => {
      const next = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[event.key];
      if (next === undefined) return;
      event.preventDefault();
      const target = tabs[(next + tabs.length) % tabs.length];
      selectTab(target);
      target.focus();
    });
  });

  /* ---------- Motion ---------- */
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const lowPower = Boolean(navigator.connection && navigator.connection.saveData) ||
    (navigator.deviceMemory || 8) <= 2 || (navigator.hardwareConcurrency || 8) <= 2;

  if (!reduced && !lowPower && "IntersectionObserver" in window) {
    document.documentElement.classList.add("motion");
    const revealer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("in");
        revealer.unobserve(entry.target);
      });
    }, { rootMargin: "0px 0px -8% 0px" });
    document.querySelectorAll(".reveal").forEach(el => revealer.observe(el));

    const layers = [...document.querySelectorAll(".layer")];
    let queued = false;
    addEventListener("scroll", () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => {
        const y = Math.min(scrollY, hero.offsetHeight);
        layers.forEach(layer => {
          layer.style.transform = `translate3d(0, ${y * layer.dataset.depth}px, 0)`;
        });
        queued = false;
      });
    }, { passive: true });
  }

  /* ---------- Active section in the nav ---------- */
  if ("IntersectionObserver" in window) {
    const links = [...document.querySelectorAll("nav a")];
    const spy = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        links.forEach(a => {
          if (a.hash === "#" + entry.target.id) a.setAttribute("aria-current", "true");
          else a.removeAttribute("aria-current");
        });
      });
    }, { rootMargin: "-45% 0px -50% 0px" });
    document.querySelectorAll("main > section").forEach(s => spy.observe(s));
  }

  /* ---------- Intake form ---------- */
  const form = document.getElementById("intake-form");
  const button = form.querySelector('button[type="submit"]');
  const statusBox = document.getElementById("form-status");
  const fields = ["business_name", "contact_email", "website_url", "service_type", "project_notes"];

  // Accepts "example.com" or a full address; returns a normalized URL, or null if invalid.
  function normalizeUrl(value) {
    const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(value) ? value : "https://" + value;
    try {
      const url = new URL(withScheme);
      const ok = /^https?:$/.test(url.protocol) && url.hostname.includes(".") && !url.username && !/\s/.test(value);
      return ok ? url.href : null;
    } catch {
      return null;
    }
  }

  const validators = {
    business_name: v => v ? "" : "Enter your business name.",
    contact_email: v => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? "" : "Enter an email address like name@example.com.",
    website_url:   v => !v || normalizeUrl(v) ? "" : "Enter a web address like example.com, or leave this empty.",
    service_type:  v => v ? "" : "Choose a service type.",
    project_notes: v => v.length >= 10 ? "" : "Add at least 10 characters about the project."
  };

  function validate(name) {
    const input = form.elements[name];
    const message = validators[name](input.value.trim());
    document.getElementById(name + "-error").textContent = message;
    input.setAttribute("aria-invalid", String(Boolean(message)));
    return !message;
  }

  function setStatus(type, message) {
    statusBox.className = "status" + (type ? " " + type : "");
    statusBox.textContent = message;
  }

  // HTTPS only; plain HTTP is allowed solely while developing on this computer.
  function webhookIsUsable() {
    if (!WEBHOOK_URL) return false;
    const url = new URL(WEBHOOK_URL, location.href);
    return url.protocol === "https:" || ["localhost", "127.0.0.1"].includes(url.hostname);
  }

  fields.forEach(name => {
    const input = form.elements[name];
    input.addEventListener("blur", () => { if (input.value) validate(name); });
    input.addEventListener("input", () => {
      if (input.getAttribute("aria-invalid") === "true") validate(name);
    });
  });

  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (button.disabled) return;
    setStatus("", "");

    const invalid = fields.filter(name => !validate(name));
    if (invalid.length) {
      form.elements[invalid[0]].focus();
      setStatus("error-state", "Please fix the highlighted fields.");
      return;
    }
    if (form.elements.fax_number.value) return;

    if (!webhookIsUsable()) {
      console.warn("Set WEBHOOK_URL in main.js to an https:// address to enable submissions.");
      setStatus("error-state", "The form is not connected yet, so your request was not sent.");
      return;
    }

    const payload = {};
    fields.forEach(name => { payload[name] = form.elements[name].value.trim(); });
    if (payload.website_url) payload.website_url = normalizeUrl(payload.website_url);

    button.disabled = true;
    button.textContent = "Sending…";
    setStatus("", "Sending your request…");
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

    try {
      const response = await fetch(WEBHOOK_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: controller.signal
      });
      if (!response.ok) throw new Error("HTTP " + response.status);
      form.reset();
      fields.forEach(name => form.elements[name].removeAttribute("aria-invalid"));
      setStatus("success", "Request sent. We will reply to the email address you entered.");
    } catch (error) {
      console.error("Intake submission failed:", error);
      setStatus("error-state", error.name === "AbortError"
        ? "The request timed out, so we could not confirm it arrived. Your details are still here; please try again."
        : "Your request could not be sent. Your details are still here; please try again in a few minutes.");
    } finally {
      clearTimeout(timer);
      button.disabled = false;
      button.textContent = "Request a Concept";
    }
  });

  document.querySelectorAll("[data-service]").forEach(link => {
    link.addEventListener("click", () => {
      form.elements.service_type.value = link.dataset.service;
      validate("service_type");
    });
  });

  document.getElementById("year").textContent = new Date().getFullYear();
  button.disabled = false;
})();
