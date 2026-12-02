
import { NextResponse } from "next/server";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const isbn = searchParams.get("isbn")?.replace(/[^0-9Xx]/g, "");

    if (!isbn || !/^(978|979)\d{10}$/.test(isbn)) {
      return NextResponse.json(
        { error: "正しいISBN-13を指定してください。" },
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
      q: `isbn:${isbn}`,
      key: apiKey,
    });

    const response = await fetch(
      `https://www.googleapis.com/books/v1/volumes?${params.toString()}`
    );

    const data = await response.json();

    if (!response.ok) {
      return NextResponse.json(
        { error: "Google Books APIでエラーが発生しました。" },
        { status: response.status }
      );
    }

    const book = data.items?.[0]?.volumeInfo;
    console.log("Google Books画像情報:", book?.imageLinks);

    // Google Booksで出版社が空欄の場合、NDLサーチで補完
    if (book && !book.publisher) {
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

        const xml = await ndlResponse.text();

console.log("NDLステータス:", ndlResponse.status);
console.log("NDL応答内容:", xml.slice(0, 2000));

if (ndlResponse.ok) {
          const decodedXml = xml
  .replace(/&lt;/g, "<")
  .replace(/&gt;/g, ">")
  .replace(/&amp;/g, "&")
  .replace(/&quot;/g, '"')
  .replace(/&apos;/g, "'");

const publisherMatch = decodedXml.match(
  /<(?:[\w.-]+:)?publisher\b[^>]*>([\s\S]*?)<\/(?:[\w.-]+:)?publisher>/
);

if (publisherMatch) {
  book.publisher = publisherMatch[1].trim();
  console.log("NDL出版社取得成功:", book.publisher);
}
        }
      } catch (error) {
        console.error("NDL出版社情報取得エラー:", error);
      }
    }

    return NextResponse.json(data);
  } catch {
    return NextResponse.json(
      { error: "書誌情報の取得に失敗しました。" },
      { status: 500 }
    );
  }
}
