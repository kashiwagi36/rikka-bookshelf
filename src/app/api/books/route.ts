
import { NextResponse } from "next/server";

type VolumeInfo = {
  title?: string;
  subtitle?: string;
  authors?: string[];
  publisher?: string;
  description?: string;
  categories?: string[];
  suggestedGenres?: string[];
};

type BookItem = {
  volumeInfo?: VolumeInfo;
};

type NdlInfo = {
  publisher: string;
  subjects: string[];
  series: string[];
  ndc: string[];
};

function decodeXml(value: string): string {
  return value
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

function extractTags(
  xml: string,
  tag: string
): string[] {
  const pattern = new RegExp(
    `<(?:[\\w.-]+:)?${tag}\\b[^>]*>([\\s\\S]*?)<\\/(?:[\\w.-]+:)?${tag}>`,
    "gi"
  );

  return Array.from(xml.matchAll(pattern))
    .map((match) =>
      decodeXml(
        match[1].replace(/<[^>]*>/g, "")
      ).trim()
    )
    .filter(Boolean);
}

async function getNdlInfo(
  isbn: string
): Promise<NdlInfo | null> {
  try {
    const params = new URLSearchParams({
      operation: "searchRetrieve",
      version: "1.2",
      recordSchema: "dcndl",
      query: `isbn=${isbn}`,
      maximumRecords: "1",
    });

    const response = await fetch(
      `https://ndlsearch.ndl.go.jp/api/sru?${params.toString()}`,
      {
        signal: AbortSignal.timeout(5000),
      }
    );

    if (!response.ok) return null;

    const xml = decodeXml(
      await response.text()
    );

    const ndc: string[] = [];

    const ndcPattern =
      /<(?:[\w.-]+:)?subject\b[^>]*(?:NDC|ndc)[^>]*>([\s\S]*?)<\/(?:[\w.-]+:)?subject>/gi;

    for (const match of xml.matchAll(ndcPattern)) {
      ndc.push(
        match[1].replace(/<[^>]*>/g, "").trim()
      );
    }

    return {
      publisher:
        extractTags(xml, "publisher")[0] ?? "",
      subjects: extractTags(xml, "subject"),
      series: [
        ...extractTags(xml, "seriesTitle"),
        ...extractTags(xml, "series"),
      ],
      ndc,
    };
  } catch (error) {
    console.error("NDL取得エラー:", error);
    return null;
  }
}

function suggestGenres(
  volume: VolumeInfo,
  ndl: NdlInfo | null
): string[] {
  const genres = new Set<string>();

  const categories = [
    ...(volume.categories ?? []),
    ...(ndl?.subjects ?? []),
  ]
    .join(" ")
    .normalize("NFKC")
    .toLowerCase();

  const series = [
    volume.publisher,
    volume.subtitle,
    ...(ndl?.series ?? []),
  ]
    .filter(Boolean)
    .join(" ")
    .normalize("NFKC")
    .toLowerCase();

  const description = (
    volume.description ?? ""
  )
    .normalize("NFKC")
    .toLowerCase();

  const metadata = `${categories} ${series}`;

  const rules: [string, RegExp][] = [
    [
      "ミステリー",
      /ミステリ|推理小説|探偵小説|mystery|detective fiction|crime fiction/,
    ],
    [
      "SF",
      /(?:^|[^a-z])sf(?:$|[^a-z])|science fiction|サイエンスフィクション|空想科学小説/,
    ],
    [
      "ファンタジー",
      /ファンタジー|fantasy/,
    ],
    [
      "ホラー",
      /ホラー|怪奇小説|恐怖小説|horror/,
    ],
    [
      "恋愛",
      /恋愛小説|romance fiction|fiction\s*\/\s*romance/,
    ],
    [
      "歴史・時代",
      /歴史小説|時代小説|historical fiction|fiction\s*\/\s*historical/,
    ],
    [
      "ライトノベル",
      /ライトノベル|light novel|電撃文庫|mf文庫j|ファンタジア文庫|スニーカー文庫|ga文庫|ガガガ文庫|オーバーラップ文庫|hj文庫|ファミ通文庫|ダッシュエックス文庫|講談社ラノベ文庫/,
    ],
    [
      "漫画",
      /漫画|マンガ|コミックス|comics|graphic novels|manga/,
    ],
    [
      "絵本",
      /絵本|picture books?/,
    ],
    [
      "児童文学",
      /児童文学|児童小説|juvenile fiction|children.s fiction/,
    ],
    [
      "図鑑",
      /図鑑|encyclopedias?/,
    ],
    [
      "ノンフィクション",
      /ノンフィクション|nonfiction|non-fiction|ルポルタージュ/,
    ],
    [
      "エッセイ",
      /エッセイ|随筆|essays/,
    ],
    [
      "伝記",
      /伝記|自伝|biography|autobiography|memoirs/,
    ],
    [
      "人文・社会",
      /哲学|心理学|社会学|政治学|経済学|社会科学|philosophy|psychology|social science|political science/,
    ],
    [
      "科学・技術",
      /自然科学|工学|情報科学|technology|engineering|computers|mathematics/,
    ],
    [
      "ビジネス",
      /経営|ビジネス|business|management/,
    ],
    [
      "実用書",
      /実用書|料理|手芸|cooking|self-help|crafts|gardening/,
    ],
  ];

  for (const [genre, pattern] of rules) {
    if (pattern.test(metadata)) {
      genres.add(genre);
    }
  }

  // NDCによる補助判定
  for (const raw of ndl?.ndc ?? []) {
    const code = raw.trim();

    if (/^726\.1/.test(code)) {
      genres.add("漫画");
    } else if (/^726\.6/.test(code)) {
      genres.add("絵本");
    } else if (/^28\d/.test(code)) {
      genres.add("伝記");
    } else if (/^1\d{2}|^3\d{2}/.test(code)) {
      genres.add("人文・社会");
    } else if (/^[45]\d{2}/.test(code)) {
      genres.add("科学・技術");
    }
  }

  // 紹介文は明示的なジャンル表現のみ利用
  const descriptionRules: [string, RegExp][] = [
    [
      "ミステリー",
      /本格ミステリ|傑作ミステリ|推理小説|ミステリー小説/,
    ],
    [
      "SF",
      /sf小説|sf作品|sf長編|傑作sf|science fiction novel/,
    ],
    [
      "ファンタジー",
      /ファンタジー小説|ファンタジー作品|異世界ファンタジー/,
    ],
    [
      "ホラー",
      /ホラー小説|ホラー作品|怪奇小説/,
    ],
    [
      "ライトノベル",
      /ライトノベル作品|人気ライトノベル/,
    ],
    [
      "ノンフィクション",
      /ノンフィクション作品|ノンフィクション小説/,
    ],
  ];

  for (const [genre, pattern] of descriptionRules) {
    if (pattern.test(description)) {
      genres.add(genre);
    }
  }

  // 絵本を児童文学に重複分類しない
  if (genres.has("絵本")) {
    genres.delete("児童文学");
  }

  // 詳細ジャンルが不明な小説
  const fictionGenres = [
    "ミステリー",
    "SF",
    "ファンタジー",
    "ホラー",
    "恋愛",
    "歴史・時代",
    "ライトノベル",
    "漫画",
    "絵本",
    "児童文学",
    "ノンフィクション",
  ];

  if (
    !fictionGenres.some((g) => genres.has(g)) &&
    /(?:^|[\s/])fiction(?:$|[\s/])|小説/.test(categories) &&
    !/nonfiction|non-fiction|ノンフィクション/.test(categories)
  ) {
    genres.add("その他の小説");
  }

  return Array.from(genres);
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);

    const isbn = searchParams
      .get("isbn")
      ?.replace(/[\s-]/g, "");

    const query = searchParams.get("q")?.trim();

    // ISBNの検証
    if (isbn) {
      if (!/^(978|979)\d{10}$/.test(isbn)) {
        return NextResponse.json(
          { error: "正しいISBN-13を指定してください。" },
          { status: 400 }
        );
      }

      const checksum = isbn
        .split("")
        .reduce(
          (sum, digit, index) =>
            sum + Number(digit) *
              (index % 2 === 0 ? 1 : 3),
          0
        );

      if (checksum % 10 !== 0) {
        return NextResponse.json(
          { error: "ISBNが正しくありません。" },
          { status: 400 }
        );
      }
    } else if (!query || query.length > 200) {
      return NextResponse.json(
        { error: "検索条件を確認してください。" },
        { status: 400 }
      );
    }

    const apiKey = process.env.GOOGLE_BOOKS_API_KEY;

    if (!apiKey) {
      return NextResponse.json(
        { error: "APIキーが設定されていません。" },
        { status: 500 }
      );
    }

    const params = new URLSearchParams({
      q: isbn ? `isbn:${isbn}` : query!,
      key: apiKey,
      maxResults: isbn ? "10" : "20",
    });

    const response = await fetch(
      `https://www.googleapis.com/books/v1/volumes?${params.toString()}`
    );

    if (!response.ok) {
      return NextResponse.json(
        {
          error:
            response.status === 429
              ? "検索回数の上限に達しました。"
              : "Google Books APIでエラーが発生しました。",
        },
        { status: response.status }
      );
    }

    const data = await response.json();
    const items: BookItem[] = data.items ?? [];

    // ISBN検索時はNDL情報も取得
    const ndl =
      isbn && items.length > 0
        ? await getNdlInfo(isbn)
        : null;

    for (const item of items) {
      const volume = item.volumeInfo;

      if (!volume) continue;

      // 出版社の補完
      if (!volume.publisher && ndl?.publisher) {
        volume.publisher = ndl.publisher;
      }

      // ジャンル候補の追加
      volume.suggestedGenres =
        suggestGenres(volume, ndl);
    }

    return NextResponse.json(data);
  } catch (error) {
    console.error("書誌情報取得エラー:", error);

    return NextResponse.json(
      { error: "書誌情報の取得に失敗しました。" },
      { status: 500 }
    );
  }
}
