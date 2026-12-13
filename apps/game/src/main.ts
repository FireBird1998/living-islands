const status = document.querySelector<HTMLOutputElement>("#build");
if (!status) {
  throw new Error("Missing build status element");
}

status.textContent = import.meta.env.DEV
  ? "Development build"
  : "Production build";
