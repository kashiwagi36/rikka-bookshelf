import { NextResponse } from "next/server";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const isbn = searchParams.get("isbn");

    if (!isbn) {
      return NextResponse.json(
        { error: "ISBNを指定してください。" },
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

    return NextResponse.json(data);
  } catch {
    return NextResponse.json(
      { error: "書誌情報の取得に失敗しました。" },
      { status: 500 }
    );
  }
}
