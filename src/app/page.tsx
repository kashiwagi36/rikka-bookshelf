
"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

export default function Home() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setUserEmail(data.session?.user.email ?? null);
      setLoading(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setUserEmail(session?.user.email ?? null);
    });

    return () => subscription.unsubscribe();
  }, []);

  const signUp = async () => {
    setMessage("登録中...");
    const { error } = await supabase.auth.signUp({ email, password });
    setMessage(error ? error.message : "登録しました。メールを確認してください。");
  };

  const signIn = async () => {
    setMessage("ログイン中...");
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    setMessage(error ? error.message : "ログインしました！");
  };

  const signOut = async () => {
    const { error } = await supabase.auth.signOut();
    setMessage(error ? error.message : "ログアウトしました。");
  };

  if (loading) {
    return <main className="p-8">読み込み中...</main>;
  }

  if (userEmail) {
    return (
      <main className="mx-auto max-w-md p-8">
        <h1 className="mb-4 text-2xl font-bold">六花の本棚</h1>
        <p>ログイン中：{userEmail}</p>
        <button
          onClick={signOut}
          className="mt-6 rounded bg-gray-800 px-4 py-2 text-white"
        >
          ログアウト
        </button>
        {message && <p className="mt-4">{message}</p>}
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-md p-8">
      <h1 className="mb-6 text-2xl font-bold">六花の本棚</h1>

      <input
        type="email"
        placeholder="メールアドレス"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        className="mb-3 w-full rounded border p-3"
      />

      <input
        type="password"
        placeholder="パスワード"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        className="mb-4 w-full rounded border p-3"
      />

      <button
        onClick={signIn}
        className="mb-3 w-full rounded bg-blue-600 p-3 text-white"
      >
        ログイン
      </button>

      <button
        onClick={signUp}
        className="w-full rounded bg-gray-600 p-3 text-white"
      >
        新しいアカウントを作成
      </button>

      {message && <p className="mt-4">{message}</p>}
    </main>
  );
}
