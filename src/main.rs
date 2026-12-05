mod catalog;

use std::{
    collections::{BTreeMap, BTreeSet},
    path::Path as FsPath,
    sync::Arc,
};

use askama::Template;
use axum::{
    Json, Router,
    body::Bytes,
    extract::{Path, RawQuery, State},
    http::{HeaderMap, StatusCode, header},
    response::{Html, IntoResponse, Response},
    routing::get,
};
use catalog::{Filters, Round, Set};

type Labels = BTreeMap<String, String>;

struct App {
    sets: Vec<Set>,
    english: Labels,
    russian: Labels,
}

impl App {
    fn labels(&self, headers: &HeaderMap) -> &Labels {
        let locale = headers
            .get_all(header::COOKIE)
            .iter()
            .filter_map(|value| value.to_str().ok())
            .flat_map(|value| value.split(';'))
            .find_map(|cookie| cookie.trim().strip_prefix("gmk-language="));
        match locale {
            Some("ru") => &self.russian,
            _ => &self.english,
        }
    }
}

#[derive(Template)]
#[template(path = "gallery.html")]
struct Gallery<'a> {
    labels: &'a Labels,
    filters: Filters,
    years: Vec<u16>,
    colors: Vec<&'a str>,
    active_filters: Vec<ActiveFilter>,
    reset_url: String,
    cards: Vec<Card<'a>>,
    total: usize,
    matched: usize,
    page: usize,
    pages: usize,
    previous: Option<String>,
    next: Option<String>,
}

struct ActiveFilter {
    field: &'static str,
    color: Option<String>,
    label: String,
    url: String,
}

struct Card<'a> {
    name: &'a str,
    image: Option<&'a str>,
    selected: &'a Round,
    href: String,
}

struct RoundLink {
    number: u16,
    year: Option<u16>,
    active: bool,
    href: String,
}

fn round_link(set: &Set, round: &Round, query: &str) -> String {
    let path = format!("/sets/{}/{}", set.id, round.id);
    if query.is_empty() {
        path
    } else {
        let encoded = form_urlencoded::Serializer::new(String::new())
            .append_pair("from", query)
            .finish();
        format!("{path}?{encoded}")
    }
}

fn round_links(set: &Set, query: &str, active: impl Fn(&Round) -> bool) -> Vec<RoundLink> {
    let mut rounds: Vec<_> = set.rounds.iter().collect();
    rounds.sort_by_key(|round| round.number);
    rounds
        .into_iter()
        .map(|round| RoundLink {
            number: round.number,
            year: round.year,
            active: active(round),
            href: round_link(set, round, query),
        })
        .collect()
}

const PAGE_SIZE: usize = 24;

fn requested_page(query: &str) -> usize {
    form_urlencoded::parse(query.as_bytes())
        .find(|(key, _)| key == "page")
        .and_then(|(_, value)| value.parse().ok())
        .unwrap_or(1)
        .max(1)
}

fn page_query(filters: &Filters, page: usize) -> String {
    let query = filters.to_query();
    if page <= 1 {
        return query;
    }
    form_urlencoded::Serializer::new(query)
        .append_pair("page", &page.to_string())
        .finish()
}

fn gallery_url(query: &str) -> String {
    if query.is_empty() {
        "/".into()
    } else {
        format!("/?{query}")
    }
}

async fn gallery_count(State(app): State<Arc<App>>, RawQuery(raw): RawQuery) -> Json<usize> {
    let filters = Filters::from_query(raw.as_deref().unwrap_or_default());
    Json(filters.count(&app.sets))
}

async fn gallery(
    State(app): State<Arc<App>>,
    RawQuery(raw): RawQuery,
    headers: HeaderMap,
) -> Response {
    let labels = app.labels(&headers);
    let raw = raw.as_deref().unwrap_or_default();
    let filters = Filters::from_query(raw);
    let mut active_filters = Vec::new();
    if !filters.search.is_empty() {
        let mut remaining = filters.clone();
        remaining.search.clear();
        active_filters.push(ActiveFilter {
            field: "q",
            color: None,
            label: format!("{}: {}", labels["search"], filters.search),
            url: gallery_url(&remaining.to_query()),
        });
    }
    if let Some(year) = filters.year {
        let mut remaining = filters.clone();
        remaining.year = None;
        active_filters.push(ActiveFilter {
            field: "year",
            color: None,
            label: format!("{}: {year}", labels["year"]),
            url: gallery_url(&remaining.to_query()),
        });
    }
    for color in &filters.colors {
        let mut remaining = filters.clone();
        remaining.colors.remove(color);
        active_filters.push(ActiveFilter {
            field: "color",
            color: Some(color.clone()),
            label: labels.get(color).unwrap_or(color).clone(),
            url: gallery_url(&remaining.to_query()),
        });
    }
    let mut reset = Filters::default();
    reset.sort.clone_from(&filters.sort);
    let reset_url = gallery_url(&reset.to_query());
    let matches = filters.apply(&app.sets);
    let matched = matches.len();
    let pages = matched.div_ceil(PAGE_SIZE).max(1);
    let page = requested_page(raw).min(pages);
    let query = page_query(&filters, page);
    let previous = (page > 1).then(|| gallery_url(&page_query(&filters, page - 1)));
    let next = (page < pages).then(|| gallery_url(&page_query(&filters, page + 1)));
    let years: BTreeSet<_> = app
        .sets
        .iter()
        .flat_map(|set| &set.rounds)
        .filter_map(|round| round.year)
        .collect();
    let colors: BTreeSet<_> = app
        .sets
        .iter()
        .flat_map(|set| &set.rounds)
        .flat_map(|round| &round.palette)
        .map(|swatch| swatch.color.as_str())
        .collect();
    let cards = matches
        .into_iter()
        .skip((page - 1) * PAGE_SIZE)
        .take(PAGE_SIZE)
        .map(|entry| Card {
            name: &entry.set.name,
            image: entry.shown.images.first().map(String::as_str),
            selected: entry.shown,
            href: round_link(entry.set, entry.shown, &query),
        })
        .collect();
    render(Gallery {
        labels,
        filters,
        active_filters,
        reset_url,
        cards,
        years: years.into_iter().rev().collect(),
        colors: colors.into_iter().collect(),
        total: app.sets.len(),
        matched,
        page,
        pages,
        previous,
        next,
    })
}

#[derive(Template)]
#[template(path = "detail.html")]
struct Detail<'a> {
    labels: &'a Labels,
    set: &'a Set,
    selected: &'a Round,
    rounds: Vec<RoundLink>,
    back: String,
    kits_url: String,
    kit_links: Vec<KitLink<'a>>,
    kit: Option<&'a catalog::Kit>,
    round_images: Vec<&'a String>,
}

struct KitLink<'a> {
    name: &'a str,
    href: String,
    image: Option<&'a str>,
}

async fn set_page(
    State(app): State<Arc<App>>,
    Path(id): Path<String>,
    RawQuery(raw): RawQuery,
    headers: HeaderMap,
) -> Response {
    detail(
        &app,
        app.labels(&headers),
        &id,
        None,
        raw.as_deref().unwrap_or_default(),
    )
}

async fn round_page(
    State(app): State<Arc<App>>,
    Path((id, round)): Path<(String, String)>,
    RawQuery(raw): RawQuery,
    headers: HeaderMap,
) -> Response {
    detail(
        &app,
        app.labels(&headers),
        &id,
        Some(&round),
        raw.as_deref().unwrap_or_default(),
    )
}

fn detail(app: &App, labels: &Labels, id: &str, round: Option<&str>, query: &str) -> Response {
    let Some(set) = app.sets.iter().find(|set| set.id == id) else {
        return localized_response((StatusCode::NOT_FOUND, labels["not_found"].clone()));
    };
    let selected = match round {
        Some(id) => set.rounds.iter().find(|round| round.id == id),
        None => set.rounds.iter().min_by(|a, b| catalog::latest(a, b)),
    };
    let Some(selected) = selected else {
        return localized_response((StatusCode::NOT_FOUND, labels["not_found"].clone()));
    };
    let from = form_urlencoded::parse(query.as_bytes())
        .find(|(key, _)| key == "from")
        .map(|(_, value)| page_query(&Filters::from_query(&value), requested_page(&value)))
        .unwrap_or_default();
    let back = gallery_url(&from);
    let kit_position = form_urlencoded::parse(query.as_bytes())
        .find(|(key, _)| key == "kit")
        .and_then(|(_, value)| value.parse::<i64>().ok());
    let kit =
        kit_position.and_then(|position| selected.kits.iter().find(|kit| kit.position == position));
    let overview = round_link(set, selected, &from);
    let delimiter = if from.is_empty() { '?' } else { '&' };
    let kit_links = selected
        .kits
        .iter()
        .map(|option| KitLink {
            name: &option.name,
            href: format!("{overview}{delimiter}kit={}", option.position),
            image: option.images.first().map(String::as_str),
        })
        .collect();
    let kit_images: BTreeSet<_> = selected.kits.iter().flat_map(|kit| &kit.images).collect();
    let mut round_images: Vec<_> = selected
        .images
        .iter()
        .filter(|image| !kit_images.contains(image))
        .collect();
    if round_images.is_empty() {
        round_images.extend(selected.images.first());
    }
    render(Detail {
        labels,
        set,
        selected,
        back,
        rounds: round_links(set, &from, |round| round.id == selected.id),
        kits_url: format!("{overview}{delimiter}view=kits#kits"),
        kit_links,
        kit,
        round_images,
    })
}

fn render(template: impl Template) -> Response {
    match template.render() {
        Ok(markup) => localized_response(Html(markup)),
        Err(error) => {
            eprintln!("{error}");
            StatusCode::INTERNAL_SERVER_ERROR.into_response()
        }
    }
}

fn localized_response(body: impl IntoResponse) -> Response {
    (
        [
            (header::CACHE_CONTROL, "private, no-cache"),
            (header::VARY, "Cookie"),
        ],
        body,
    )
        .into_response()
}

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let db_path = std::env::var_os("GMK_DB_PATH").unwrap_or_else(|| "data/catalog.sqlite3".into());
    let sets = catalog::load(FsPath::new(&db_path))?;
    let mut english: Labels = serde_json::from_str(include_str!("../locales/en.json"))?;
    let mut russian: Labels = serde_json::from_str(include_str!("../locales/ru.json"))?;
    for swatch in sets
        .iter()
        .flat_map(|set| &set.rounds)
        .flat_map(|round| &round.palette)
    {
        let fallback = english
            .entry(swatch.color.clone())
            .or_insert_with(|| swatch.color.replace('-', " "));
        russian
            .entry(swatch.color.clone())
            .or_insert_with(|| fallback.clone());
    }
    let app = Arc::new(App {
        sets,
        english,
        russian,
    });
    let mut router = Router::new()
        .route("/", get(gallery))
        .route("/catalog/count", get(gallery_count))
        .route("/sets/{id}", get(set_page))
        .route("/sets/{id}/{round}", get(round_page))
        .route(
            "/style.css",
            get(|| async {
                (
                    [(header::CONTENT_TYPE, "text/css; charset=utf-8")],
                    include_str!("../static/style.css"),
                )
            }),
        )
        .route(
            "/catalog-navigation.js",
            get(|| async {
                (
                    [(header::CONTENT_TYPE, "text/javascript; charset=utf-8")],
                    include_str!("../static/catalog-navigation.js"),
                )
            }),
        )
        .route(
            "/gallery.js",
            get(|| async {
                (
                    [(header::CONTENT_TYPE, "text/javascript; charset=utf-8")],
                    include_str!("../static/gallery.js"),
                )
            }),
        )
        .route(
            "/detail.js",
            get(|| async {
                (
                    [(header::CONTENT_TYPE, "text/javascript; charset=utf-8")],
                    include_str!("../static/detail.js"),
                )
            }),
        )
        .route(
            "/theme.js",
            get(|| async {
                (
                    [(header::CONTENT_TYPE, "text/javascript; charset=utf-8")],
                    include_str!("../static/theme.js"),
                )
            }),
        )
        .with_state(app);
    let font_dir = std::env::var_os("GMK_FONT_DIR").unwrap_or_else(|| ".".into());
    for name in ["SegoeWP.ttf", "SegoeWP-Light.ttf", "SegoeWP-Semibold.ttf"] {
        if let Ok(font) = std::fs::read(FsPath::new(&font_dir).join(name)) {
            let font = Bytes::from(font);
            router = router.route(
                &format!("/fonts/{name}"),
                get(move || async move { ([(header::CONTENT_TYPE, "font/ttf")], font) }),
            );
        }
    }
    let bind = std::env::var("GMK_BIND").unwrap_or_else(|_| "127.0.0.1:3000".into());
    let listener = tokio::net::TcpListener::bind(bind).await?;
    println!("GMK Library · http://{}", listener.local_addr()?);
    axum::serve(listener, router).await?;
    Ok(())
}
