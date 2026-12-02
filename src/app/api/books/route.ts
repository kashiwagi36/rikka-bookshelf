
import { NextResponse } from "next/server";

type BookItem = {
  volumeInfo?: {
    publisher?: string;
  };
};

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
            sum + Number(digit) * (index % 2 === 0 ? 1 : 3),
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

    // Google Books API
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

    // 国立国会図書館サーチで出版社を補完
    if (
      isbn &&
      items.some(
        (item) =>
          item.volumeInfo &&
          !item.volumeInfo.publisher
      )
    ) {
      try {
        const ndlParams = new URLSearchParams({
          operation: "searchRetrieve",
          version: "1.2",
          recordSchema: "dc",
          query: `isbn=${isbn}`,
          maximumRecords: "1",
        });

        const ndlResponse = await fetch(
          `https://ndlsearch.ndl.go.jp/api/sru?${ndlParams.toString()}`
        );

        if (ndlResponse.ok) {
          const xml = await ndlResponse.text();

          const decodedXml = xml
            .replace(/&lt;/g, "<")
            .replace(/&gt;/g, ">")
            .replace(/&amp;/g, "&")
            .replace(/&quot;/g, '"')
            .replace(/&apos;/g, "'");

          const publisherMatch = decodedXml.match(
            /<(?:[\w.-]+:)?publisher\b[^>]*>([\s\S]*?)<\/(?:[\w.-]+:)?publisher>/
          );

          const publisher =
            publisherMatch?.[1]?.trim();

          if (publisher) {
            for (const item of items) {
              if (
                item.volumeInfo &&
                !item.volumeInfo.publisher
              ) {
                item.volumeInfo.publisher = publisher;
              }
            }
          }
        }
      } catch (error) {
        console.error(
          "NDL出版社情報取得エラー:",
          error
        );
      }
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
