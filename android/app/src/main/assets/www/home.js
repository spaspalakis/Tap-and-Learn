/**
 * Homepage — επιλογή βιβλίου από library.json
 */

const grid = document.getElementById("book-grid");
const errEl = document.getElementById("home-error");

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function bookReaderUrl(book) {
  const q = new URLSearchParams();
  q.set("lesson", book.lesson);
  return `reader.html?${q.toString()}`;
}

function renderBooks(books) {
  if (!grid) return;
  grid.replaceChildren();
  for (const book of books) {
    const li = document.createElement("li");
    li.className = "book-card-wrap";
    const accent = book.color || "#7eb8ff";
    li.innerHTML = `
      <a class="book-card" href="${escapeHtml(bookReaderUrl(book))}" style="--book-accent: ${escapeHtml(accent)}">
        <span class="book-card-cover">
          <img src="${escapeHtml(book.cover || "")}" alt="" loading="lazy" decoding="async" />
        </span>
        <span class="book-card-body">
          <span class="book-card-title">${escapeHtml(book.title)}</span>
          ${book.subtitle ? `<span class="book-card-sub">${escapeHtml(book.subtitle)}</span>` : ""}
        </span>
      </a>
    `;
    const img = li.querySelector("img");
    if (img && !book.cover) {
      img.remove();
    } else if (img) {
      img.addEventListener("error", () => {
        img.closest(".book-card-cover")?.classList.add("is-placeholder");
        img.remove();
      });
    }
    grid.appendChild(li);
  }
}

async function loadLibrary() {
  const res = await fetch(`library.json?cb=${Date.now()}`, { cache: "no-store" });
  if (!res.ok) throw new Error(`library.json: ${res.status}`);
  const data = await res.json();
  const books = data.books?.filter((b) => b.lesson) ?? [];
  if (!books.length) throw new Error("Δεν υπάρχουν βιβλία στο library.json");
  renderBooks(books);
}

loadLibrary().catch((err) => {
  console.error(err);
  if (errEl) {
    errEl.hidden = false;
    errEl.textContent = `Δεν φορτώθηκε η βιβλιοθήκη: ${err.message}`;
  }
});
