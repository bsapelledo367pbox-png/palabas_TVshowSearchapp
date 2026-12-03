// =========================================================
// PALABAS · Movie and TV Series Search
// Powered by The Movie Database (TMDB) API
// =========================================================

const form = document.getElementById("searchForm");
const input = document.getElementById("query");
const statusText = document.getElementById("status");
const results = document.getElementById("results");
const dialog = document.getElementById("details");
const detailsBody = document.getElementById("detailsBody");
const closeBtn = document.getElementById("closeDetails");
const modeBadge = document.getElementById("modeBadge");
const typeFilter = document.getElementById("typeFilter");

let currentResults = [];
let searchController = null;

modeBadge.textContent = "TMDB · Live search";

function setStatus(message, type = "info") {
  statusText.textContent = message;
  statusText.className = `status ${type}`;
}

function makeElement(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = text;
  return node;
}

function getTitle(item) {
  return item.title || item.name || "Untitled";
}

function getDate(item) {
  return item.release_date || item.first_air_date || "";
}

function getYear(item) {
  const date = getDate(item);
  return date ? date.slice(0, 4) : "Release date unavailable";
}

function getMediaType(item) {
  return item.media_type || (item.title ? "movie" : "tv");
}

function getPosterPath(path) {
  return path ? `${TMDB_IMAGE_BASE_URL}${path}` : "";
}

function createPoster(path, title, className = "poster") {
  if (!path) return makeElement("div", `${className} poster-none`, "No poster available");
  const img = makeElement("img", className);
  img.src = getPosterPath(path);
  img.alt = `Poster for ${title}`;
  img.loading = "lazy";
  img.onerror = () => img.replaceWith(makeElement("div", `${className} poster-none`, "Poster unavailable"));
  return img;
}

function formatRating(value) {
  return typeof value === "number" && value > 0 ? `★ ${value.toFixed(1)} / 10` : "Not rated";
}

async function getJSON(url, signal) {
  const response = await fetch(url, { signal });
  if (response.status === 401) {
    throw new Error("Your TMDB API key is missing or invalid. Check config.js.");
  }
  if (response.status === 429) {
    throw new Error("Too many requests. Please wait a moment and try again.");
  }
  if (!response.ok) {
    throw new Error(`TMDB request failed (${response.status}). Please try again.`);
  }
  return response.json();
}

function buildSearchURL(query, mediaType, page = 1) {
  const endpoint = mediaType === "all" ? "/search/multi" : `/search/${mediaType}`;
  const params = new URLSearchParams({
    api_key: TMDB_API_KEY,
    query,
    language: TMDB_LANGUAGE,
    page: String(page),
    include_adult: "false"
  });
  return `${TMDB_BASE_URL}${endpoint}?${params.toString()}`;
}

function renderResults(items) {
  results.replaceChildren();
  currentResults = items;

  if (!items.length) {
    setStatus("No results found. Try another movie or TV series title.", "info");
    return;
  }

  setStatus(`Found ${items.length} result${items.length === 1 ? "" : "s"}. Select a title to see more details.`, "info");

  const fragment = document.createDocumentFragment();
  items.forEach((item, index) => {
    const type = getMediaType(item);
    const title = getTitle(item);
    const card = makeElement("button", "card");
    card.type = "button";
    card.dataset.index = String(index);
    card.setAttribute("aria-label", `View details for ${title}`);

    card.appendChild(createPoster(item.poster_path, title));
    const label = makeElement("span", `type-tag ${type}`, type === "movie" ? "MOVIE" : "TV SERIES");
    card.appendChild(label);
    card.appendChild(makeElement("span", "title", title));
    card.appendChild(makeElement("span", "year", getYear(item)));
    card.appendChild(makeElement("span", "rating", formatRating(item.vote_average)));
    fragment.appendChild(card);
  });
  results.appendChild(fragment);
}

async function searchTitles(query) {
  const cleanQuery = query.trim();
  if (!cleanQuery) {
    results.replaceChildren();
    setStatus("Please enter a movie or TV series title.", "info");
    input.focus();
    return;
  }

  if (!TMDB_API_KEY || TMDB_API_KEY === "PASTE_YOUR_TMDB_API_KEY_HERE") {
    setStatus("Add your TMDB API key in config.js before searching.", "error");
    return;
  }

  if (searchController) searchController.abort();
  searchController = new AbortController();
  results.replaceChildren();
  setStatus("Searching TMDB…", "loading");

  try {
    const selectedType = typeFilter.value;
    const data = await getJSON(buildSearchURL(cleanQuery, selectedType), searchController.signal);
    let items = (data.results || []).filter(item => {
      const type = getMediaType(item);
      return (type === "movie" || type === "tv") && item.poster_path;
    });

    // Put the closest title matches first while preserving the API's relevance order otherwise.
    const normalizedQuery = cleanQuery.toLowerCase();
    items.sort((a, b) => {
      const aExact = getTitle(a).toLowerCase() === normalizedQuery ? 1 : 0;
      const bExact = getTitle(b).toLowerCase() === normalizedQuery ? 1 : 0;
      return bExact - aExact;
    });

    renderResults(items.slice(0, RESULTS_PER_PAGE));
  } catch (error) {
    if (error.name === "AbortError") return;
    console.error("Search error:", error);
    setStatus(error.message || "Something went wrong while searching.", "error");
  }
}

function addInfoLine(container, label, value) {
  if (!value) return;
  const line = makeElement("p", "meta");
  const strong = makeElement("strong", "", `${label}: `);
  line.append(strong, document.createTextNode(String(value)));
  container.appendChild(line);
}

function renderDetails(item, type) {
  detailsBody.replaceChildren();
  const title = getTitle(item);
  detailsBody.appendChild(createPoster(item.poster_path, title, "detail-poster"));

  const info = makeElement("div", "info");
  const heading = makeElement("h2", "", title);
  heading.id = "detailsTitle";
  info.appendChild(heading);
  info.appendChild(makeElement("p", "score", formatRating(item.vote_average)));
  addInfoLine(info, "Type", type === "movie" ? "Movie" : "TV Series");
  addInfoLine(info, type === "movie" ? "Release date" : "First aired", getDate(item));
  if (type === "movie") {
    if (item.runtime) addInfoLine(info, "Runtime", `${item.runtime} minutes`);
    if (item.status) addInfoLine(info, "Status", item.status);
  } else {
    if (item.number_of_seasons) addInfoLine(info, "Seasons", item.number_of_seasons);
    if (item.number_of_episodes) addInfoLine(info, "Episodes", item.number_of_episodes);
    if (item.status) addInfoLine(info, "Status", item.status);
  }
  if (item.genres && item.genres.length) {
    addInfoLine(info, "Genres", item.genres.map(genre => genre.name).join(", "));
  }
  if (item.original_language) addInfoLine(info, "Original language", item.original_language.toUpperCase());

  info.appendChild(makeElement("h3", "", "Overview"));
  info.appendChild(makeElement("p", "plot", item.overview || "No description is available for this title."));

  const castHeading = makeElement("h3", "", "Cast");
  info.appendChild(castHeading);
  const castList = makeElement("ul", "cast");
  const cast = item.credits && item.credits.cast ? item.credits.cast.slice(0, 10) : [];
  if (cast.length) {
    cast.forEach(person => {
      const li = makeElement("li");
      li.append(document.createTextNode(person.name || "Unknown"));
      if (person.character) li.append(makeElement("span", "", ` · ${person.character}`));
      castList.appendChild(li);
    });
  } else {
    castList.appendChild(makeElement("li", "muted", "Cast information unavailable."));
  }
  info.appendChild(castList);

  if (type === "tv" && item.seasons && item.seasons.length) {
    info.appendChild(makeElement("h3", "", "Seasons"));
    const seasonNames = item.seasons
      .filter(season => season.season_number > 0)
      .map(season => `${season.name} (${season.episode_count} episodes)`);
    info.appendChild(makeElement("p", "meta", seasonNames.join(" · ") || "Season information unavailable."));
  }

  const links = makeElement("div", "links");
  const tmdbLink = makeElement("a", "", "View on TMDB ↗");
  tmdbLink.href = `https://www.themoviedb.org/${type}/${item.id}`;
  tmdbLink.target = "_blank";
  tmdbLink.rel = "noopener noreferrer";
  links.appendChild(tmdbLink);
  info.appendChild(links);
  detailsBody.appendChild(info);
}

async function showDetails(item) {
  const type = getMediaType(item);
  const append = type === "movie" ? "credits" : "credits";
  const params = new URLSearchParams({
    api_key: TMDB_API_KEY,
    language: TMDB_LANGUAGE,
    append_to_response: append
  });
  const url = `${TMDB_BASE_URL}/${type}/${item.id}?${params.toString()}`;
  detailsBody.replaceChildren(makeElement("p", "status loading", "Loading title details…"));
  if (!dialog.open) dialog.showModal();

  try {
    const fullItem = await getJSON(url);
    renderDetails(fullItem, type);
  } catch (error) {
    console.error("Details error:", error);
    detailsBody.replaceChildren(makeElement("p", "status error", error.message || "Could not load title details."));
  }
}

form.addEventListener("submit", event => {
  event.preventDefault();
  searchTitles(input.value);
});

typeFilter.addEventListener("change", () => {
  if (input.value.trim()) searchTitles(input.value);
});

results.addEventListener("click", event => {
  const card = event.target.closest(".card");
  if (!card) return;
  const item = currentResults[Number(card.dataset.index)];
  if (item) showDetails(item);
});

closeBtn.addEventListener("click", () => dialog.close());
dialog.addEventListener("click", event => {
  if (event.target === dialog) dialog.close();
});

document.addEventListener("keydown", event => {
  if (event.key === "Escape" && dialog.open) dialog.close();
});
