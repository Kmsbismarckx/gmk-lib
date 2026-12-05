use std::{cmp::Ordering, collections::BTreeSet, io, path::Path};

use rusqlite::{Connection, OpenFlags, OptionalExtension, Statement, params};

pub struct Set {
    pub id: String,
    pub name: String,
    pub rounds: Vec<Round>,
}

pub struct Round {
    pub id: String,
    pub number: u16,
    pub designer: String,
    pub aliases: Vec<String>,
    pub year: Option<u16>,
    pub date: Option<String>,
    pub palette: Vec<Swatch>,
    pub images: Vec<String>,
    pub kits: Vec<Kit>,
    pub source: String,
    pub details: Option<RoundDetails>,
}

pub struct RoundDetails {
    pub profile: Option<String>,
    pub opened: Option<String>,
    pub closed: Option<String>,
    pub date_source: Option<String>,
    pub color_headers: Vec<String>,
    pub color_rows: Vec<Vec<String>>,
}

pub struct Kit {
    pub position: i64,
    pub name: String,
    pub images: Vec<String>,
}

pub struct Swatch {
    pub color: String,
    pub hex: String,
}

pub fn load(path: &Path) -> Result<Vec<Set>, Box<dyn std::error::Error>> {
    let mut connection = Connection::open_with_flags(path, OpenFlags::SQLITE_OPEN_READ_ONLY)
        .map_err(|error| {
            io::Error::other(format!("Cannot open catalog {}: {error}", path.display()))
        })?;
    let transaction = connection.transaction()?;
    {
        let mut foreign_keys = transaction.prepare("PRAGMA foreign_key_check")?;
        if foreign_keys.exists([])? {
            return Err(io::Error::new(
                io::ErrorKind::InvalidData,
                "Catalog contains broken foreign keys",
            )
            .into());
        }
    }

    let sets = {
        let mut sets = transaction.prepare("SELECT id, name FROM sets ORDER BY id")?;
        let mut rounds = transaction.prepare(
            "SELECT id, number, designer, year, date, source
             FROM rounds WHERE set_id = ?1 ORDER BY number",
        )?;
        let mut aliases = transaction.prepare(
            "SELECT alias FROM round_aliases WHERE set_id = ?1 AND round_id = ?2 ORDER BY position",
        )?;
        let mut swatches = transaction.prepare(
            "SELECT color, hex FROM round_swatches WHERE set_id = ?1 AND round_id = ?2 ORDER BY position",
        )?;
        let mut images = transaction.prepare(
            "SELECT url FROM round_images WHERE set_id = ?1 AND round_id = ?2 ORDER BY position",
        )?;
        let mut kits = transaction.prepare(
            "SELECT position, name FROM round_kits WHERE set_id = ?1 AND round_id = ?2 ORDER BY position",
        )?;

        let has_kit_images = transaction
            .prepare(
                "SELECT 1 FROM sqlite_schema WHERE type = 'table' AND name = 'round_kit_images'",
            )?
            .exists([])?;
        let mut kit_images = has_kit_images
            .then(|| {
                transaction.prepare(
                    "SELECT url FROM round_kit_images
             WHERE set_id = ?1 AND round_id = ?2 AND kit_position = ?3 ORDER BY position",
                )
            })
            .transpose()?;
        let has_details = transaction
            .prepare("SELECT 1 FROM sqlite_schema WHERE type = 'table' AND name = 'round_details'")?
            .exists([])?;
        let mut details = has_details
            .then(|| {
                transaction.prepare(
                    "SELECT profile, gb_open, gb_close, date_source, color_codes FROM round_details
                     WHERE set_id = ?1 AND round_id = ?2",
                )
            })
            .transpose()?;

        let mut catalog = Vec::new();
        let mut set_rows = sets.query([])?;
        while let Some(set_row) = set_rows.next()? {
            let set_id: String = set_row.get(0)?;
            let mut set = Set {
                id: set_id,
                name: set_row.get(1)?,
                rounds: Vec::new(),
            };

            let mut round_rows = rounds.query([&set.id])?;
            while let Some(row) = round_rows.next()? {
                let id: String = row.get(0)?;
                let key = [&set.id, &id];
                let palette = swatches
                    .query_map(key, |row| {
                        Ok(Swatch {
                            color: row.get(0)?,
                            hex: row.get(1)?,
                        })
                    })?
                    .collect::<rusqlite::Result<_>>()?;
                let mut kit_rows = kits.query(key)?;
                let mut round_kits = Vec::new();
                while let Some(kit) = kit_rows.next()? {
                    let position = kit.get::<_, i64>(0)?;
                    let images = match &mut kit_images {
                        Some(statement) => statement
                            .query_map(params![&set.id, &id, position], |row| row.get(0))?
                            .collect::<rusqlite::Result<_>>()?,
                        None => Vec::new(),
                    };
                    round_kits.push(Kit {
                        position,
                        name: kit.get(1)?,
                        images,
                    });
                }
                let details = match &mut details {
                    Some(statement) => statement
                        .query_row(key, |row| {
                            let encoded: String = row.get(4)?;
                            let mut table = serde_json::from_str::<Vec<Vec<String>>>(&encoded)
                                .map_err(|error| {
                                    rusqlite::Error::FromSqlConversionFailure(
                                        4,
                                        rusqlite::types::Type::Text,
                                        Box::new(error),
                                    )
                                })?
                                .into_iter();
                            let date_source: Option<String> = row.get(3)?;
                            Ok(RoundDetails {
                                profile: row.get(0)?,
                                opened: row.get(1)?,
                                closed: row.get(2)?,
                                date_source: date_source
                                    .filter(|source| source.starts_with("https://")),
                                color_headers: table.next().unwrap_or_default(),
                                color_rows: table.collect(),
                            })
                        })
                        .optional()?,
                    None => None,
                };
                set.rounds.push(Round {
                    number: row.get(1)?,
                    designer: row.get(2)?,
                    year: row.get(3)?,
                    date: row.get(4)?,
                    source: row.get(5)?,
                    aliases: read_strings(&mut aliases, &set.id, &id)?,
                    images: read_strings(&mut images, &set.id, &id)?,
                    kits: round_kits,
                    id,
                    palette,
                    details,
                });
            }
            validate_set(&set)?;
            catalog.push(set);
        }
        catalog
    };
    transaction.commit()?;
    Ok(sets)
}

fn read_strings(
    statement: &mut Statement<'_>,
    set_id: &str,
    round_id: &str,
) -> rusqlite::Result<Vec<String>> {
    statement
        .query_map(params![set_id, round_id], |row| row.get(0))?
        .collect()
}

fn validate_set(set: &Set) -> io::Result<()> {
    if !valid_id(&set.id)
        || set.name.trim().is_empty()
        || set.rounds.is_empty()
        || set.rounds.iter().any(|round| {
            !valid_id(&round.id)
                || round.number == 0
                || !round.source.starts_with("https://")
                || round
                    .images
                    .iter()
                    .chain(round.kits.iter().flat_map(|kit| &kit.images))
                    .any(|image| !image.starts_with("https://"))
                || round
                    .date
                    .as_ref()
                    .is_some_and(|date| !valid_date(date, round.year))
                || round.palette.iter().any(|swatch| {
                    !valid_id(&swatch.color)
                        || swatch.hex.len() != 7
                        || !swatch.hex.starts_with('#')
                        || !swatch.hex.as_bytes()[1..].iter().all(u8::is_ascii_hexdigit)
                })
        })
    {
        return Err(io::Error::new(
            io::ErrorKind::InvalidData,
            format!("Invalid set in catalog: {}", set.id),
        ));
    }
    Ok(())
}

fn valid_id(id: &str) -> bool {
    !id.is_empty()
        && id
            .bytes()
            .all(|byte| byte.is_ascii_lowercase() || byte.is_ascii_digit() || byte == b'-')
}

fn valid_date(date: &str, year: Option<u16>) -> bool {
    if date.len() != 10 || !date.is_ascii() || &date[4..5] != "-" || &date[7..8] != "-" {
        return false;
    }
    let digits = [&date[..4], &date[5..7], &date[8..]];
    if digits
        .iter()
        .any(|part| !part.bytes().all(|byte| byte.is_ascii_digit()))
    {
        return false;
    }
    let [y, month, day] = digits.map(|part| part.parse::<u16>().unwrap_or_default());
    let days = match month {
        2 if y % 4 == 0 && (y % 100 != 0 || y % 400 == 0) => 29,
        2 => 28,
        4 | 6 | 9 | 11 => 30,
        1 | 3 | 5 | 7 | 8 | 10 | 12 => 31,
        _ => 0,
    };
    year == Some(y) && y > 0 && (1..=days).contains(&day)
}

const DEFAULT_SORT: &str = "new";

#[derive(Clone)]
pub struct Filters {
    pub search: String,
    pub year: Option<u16>,
    pub colors: BTreeSet<String>,
    all_colors: bool,
    pub sort: String,
}

impl Default for Filters {
    fn default() -> Self {
        Self {
            search: String::new(),
            year: None,
            colors: BTreeSet::new(),
            all_colors: false,
            sort: DEFAULT_SORT.into(),
        }
    }
}

impl Filters {
    pub fn includes_color(&self, color: &str) -> bool {
        self.colors.contains(color)
    }

    pub fn all_colors(&self) -> bool {
        self.all_colors && self.colors.len() >= 2
    }

    pub fn from_query(query: &str) -> Self {
        let mut filters = Self::default();
        for (key, value) in form_urlencoded::parse(query.as_bytes()) {
            match key.as_ref() {
                "q" => filters.search = value.trim().to_owned(),
                "year" => filters.year = value.parse().ok(),
                "color" if valid_id(&value) => {
                    filters.colors.insert(value.into_owned());
                }
                "match" => filters.all_colors = value == "all",
                "sort" if matches!(value.as_ref(), DEFAULT_SORT | "old" | "az" | "za") => {
                    filters.sort = value.into_owned();
                }
                _ => {}
            }
        }
        filters
    }

    pub fn to_query(&self) -> String {
        let mut query = form_urlencoded::Serializer::new(String::new());
        if !self.search.is_empty() {
            query.append_pair("q", &self.search);
        }
        if let Some(year) = self.year {
            query.append_pair("year", &year.to_string());
        }
        for color in &self.colors {
            query.append_pair("color", color);
        }
        if self.all_colors() {
            query.append_pair("match", "all");
        }
        if self.sort != DEFAULT_SORT {
            query.append_pair("sort", &self.sort);
        }
        query.finish()
    }

    fn matches_round(&self, set: &Set, round: &Round, words: &str) -> bool {
        let names = format!(
            "{} {} {}",
            set.name,
            round.designer,
            round.aliases.join(" ")
        )
        .to_lowercase();
        let has_color = |color: &String| round.palette.iter().any(|swatch| &swatch.color == color);
        words.split_whitespace().all(|word| names.contains(word))
            && self.year.is_none_or(|year| round.year == Some(year))
            && (self.colors.is_empty()
                || if self.all_colors() {
                    self.colors.iter().all(has_color)
                } else {
                    self.colors.iter().any(has_color)
                })
    }

    pub fn count(&self, sets: &[Set]) -> usize {
        let words = self.search.to_lowercase();
        sets.iter()
            .filter(|set| {
                set.rounds
                    .iter()
                    .any(|round| self.matches_round(set, round, &words))
            })
            .count()
    }

    pub fn apply<'a>(&self, sets: &'a [Set]) -> Vec<Match<'a>> {
        let words = self.search.to_lowercase();
        let mut matches: Vec<_> = sets
            .iter()
            .filter_map(|set| {
                let shown = set
                    .rounds
                    .iter()
                    .filter(|round| self.matches_round(set, round, &words))
                    .min_by(|a, b| latest(a, b))?;
                Some(Match { set, shown })
            })
            .collect();

        matches.sort_by(|a, b| {
            let names = || a.set.name.to_lowercase().cmp(&b.set.name.to_lowercase());
            let order = match self.sort.as_str() {
                "old" => date_order(a.shown, b.shown, false),
                "az" => names(),
                "za" => names().reverse(),
                _ => date_order(a.shown, b.shown, true),
            };
            order.then_with(names).then_with(|| a.set.id.cmp(&b.set.id))
        });
        matches
    }
}

pub struct Match<'a> {
    pub set: &'a Set,
    pub shown: &'a Round,
}

pub fn latest(a: &Round, b: &Round) -> Ordering {
    date_order(a, b, true).then_with(|| b.number.cmp(&a.number))
}

fn date_order(a: &Round, b: &Round, newest: bool) -> Ordering {
    match (a.year, b.year) {
        (Some(a_year), Some(b_year)) => {
            let years = a_year.cmp(&b_year);
            (if newest { years.reverse() } else { years }).then_with(|| match (&a.date, &b.date) {
                (Some(a), Some(b)) if newest => b.cmp(a),
                (Some(a), Some(b)) => a.cmp(b),
                (Some(_), None) => Ordering::Less,
                (None, Some(_)) => Ordering::Greater,
                (None, None) => Ordering::Equal,
            })
        }
        (Some(_), None) => Ordering::Less,
        (None, Some(_)) => Ordering::Greater,
        (None, None) => Ordering::Equal,
    }
}
