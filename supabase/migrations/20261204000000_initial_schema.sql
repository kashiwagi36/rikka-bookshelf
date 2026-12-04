-- 検証用 DB の構築 SQL を記録した初期スキーマ。適用条件は README.md を参照。
BEGIN;
SET LOCAL search_path = public, extensions;

CREATE TABLE public.families (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 name text NOT NULL,
 invite_code text NOT NULL UNIQUE DEFAULT replace(gen_random_uuid()::text,'-',''),
 created_by uuid NOT NULL REFERENCES auth.users(id),
 created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.family_members (
 family_id uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
 user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 role text NOT NULL DEFAULT 'member' CHECK(role IN ('owner','member')),
 PRIMARY KEY(family_id,user_id)
);

CREATE TABLE public.authors (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 family_id uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
 name text NOT NULL CHECK(length(trim(name))>0),
 UNIQUE(family_id,name),
 UNIQUE(id,family_id)
);

CREATE TABLE public.genres (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 family_id uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
 name text NOT NULL,
 UNIQUE(family_id,name),
 UNIQUE(id,family_id)
);

CREATE TABLE public.labels (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 family_id uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
 name text NOT NULL,
 UNIQUE(family_id,name),
 UNIQUE(id,family_id)
);

CREATE TABLE public.books (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 family_id uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
 title text NOT NULL,
 author text NOT NULL,
 publisher text,
 publication_date date,
 isbn text,
 cover_url text,
 created_by uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 is_favorite boolean NOT NULL DEFAULT false,
 is_author_best boolean NOT NULL DEFAULT false,
 favorite_reason text,
 label_id uuid,
 UNIQUE(id,family_id),
 CONSTRAINT books_label_family_fk FOREIGN KEY(label_id,family_id) REFERENCES public.labels(id,family_id)
);

CREATE TABLE public.author_aliases (
 family_id uuid NOT NULL,
 author_id uuid NOT NULL,
 name text NOT NULL,
 PRIMARY KEY(family_id,name),
 FOREIGN KEY(author_id,family_id) REFERENCES public.authors(id,family_id) ON DELETE CASCADE
);

CREATE TABLE public.book_authors (
 family_id uuid NOT NULL,
 book_id uuid NOT NULL,
 author_id uuid NOT NULL,
 PRIMARY KEY(book_id,author_id),
 UNIQUE(book_id,author_id,family_id),
 FOREIGN KEY(author_id,family_id) REFERENCES public.authors(id,family_id) ON DELETE CASCADE,
 FOREIGN KEY(book_id,family_id) REFERENCES public.books(id,family_id) ON DELETE CASCADE
);

CREATE TABLE public.author_best_books (
 family_id uuid NOT NULL,
 author_id uuid NOT NULL,
 book_id uuid NOT NULL,
 PRIMARY KEY(family_id,author_id),
 FOREIGN KEY(book_id,author_id,family_id) REFERENCES public.book_authors(book_id,author_id,family_id) ON DELETE CASCADE
);

CREATE TABLE public.book_genres (
 family_id uuid NOT NULL,
 book_id uuid NOT NULL,
 genre_id uuid NOT NULL,
 PRIMARY KEY(book_id,genre_id),
 FOREIGN KEY(book_id,family_id) REFERENCES public.books(id,family_id) ON DELETE CASCADE,
 FOREIGN KEY(genre_id,family_id) REFERENCES public.genres(id,family_id) ON DELETE CASCADE
);

CREATE TABLE public.favorites (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 family_id uuid NOT NULL,
 book_id uuid NOT NULL,
 added_by uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id),
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(family_id,book_id),
 FOREIGN KEY(book_id,family_id) REFERENCES public.books(id,family_id) ON DELETE CASCADE
);

CREATE TABLE public.reading_logs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 family_id uuid NOT NULL,
 book_id uuid NOT NULL,
 read_on date NOT NULL,
 favorite_quote text,
 comment text,
 recorded_by uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 reading_method text NOT NULL DEFAULT 'read' CHECK(reading_method IN ('read','read_to')),
 FOREIGN KEY(book_id,family_id) REFERENCES public.books(id,family_id) ON DELETE CASCADE
);

CREATE TABLE public.top_100 (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 family_id uuid NOT NULL,
 book_id uuid NOT NULL,
 author_name text NOT NULL,
 rank smallint NOT NULL CHECK(rank BETWEEN 1 AND 100),
 selected_by uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id),
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(family_id,book_id),
 UNIQUE(family_id,rank),
 FOREIGN KEY(book_id,family_id) REFERENCES public.books(id,family_id) ON DELETE CASCADE
);

CREATE UNIQUE INDEX books_family_isbn_unique
 ON public.books(family_id,isbn)
 WHERE isbn IS NOT NULL;

CREATE UNIQUE INDEX top_100_unique_author
 ON public.top_100(family_id,lower(btrim(author_name)));

CREATE FUNCTION public.is_family_member(p_family_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
 SELECT EXISTS(
  SELECT 1 FROM public.family_members
  WHERE family_id=p_family_id AND user_id=auth.uid()
 );
$$;

CREATE FUNCTION public.create_family(p_name text)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE v_id uuid;
BEGIN
 IF auth.uid() IS NULL THEN
  RAISE EXCEPTION 'ログインが必要です';
 END IF;
 INSERT INTO public.families(name,created_by)
 VALUES(p_name,auth.uid()) RETURNING id INTO v_id;
 INSERT INTO public.family_members(family_id,user_id,role)
 VALUES(v_id,auth.uid(),'owner');
 RETURN v_id;
END;
$$;

CREATE FUNCTION public.join_family(p_invite_code text)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE v_id uuid;
BEGIN
 IF auth.uid() IS NULL THEN
  RAISE EXCEPTION 'ログインが必要です';
 END IF;
 SELECT id INTO v_id FROM public.families
 WHERE invite_code=p_invite_code;
 IF v_id IS NULL THEN
  RAISE EXCEPTION '招待コードが見つかりません';
 END IF;
 INSERT INTO public.family_members(family_id,user_id)
 VALUES(v_id,auth.uid()) ON CONFLICT DO NOTHING;
 RETURN v_id;
END;
$$;

CREATE FUNCTION public.save_shelf_book(
 p_family uuid,
 p_book uuid,
 p_values jsonb,
 p_authors uuid[],
 p_genres uuid[]
)
RETURNS uuid
LANGUAGE plpgsql
SET search_path TO 'public'
AS $$
DECLARE bid uuid; aid uuid; gid uuid;
BEGIN
 IF NOT public.is_family_member(p_family) THEN
  RAISE EXCEPTION 'Access denied';
 END IF;
 IF cardinality(p_authors)=0 OR p_authors IS NULL THEN
  RAISE EXCEPTION 'Author required';
 END IF;
 IF p_book IS NULL THEN
  INSERT INTO books(
   family_id,title,author,publisher,publication_date,
   isbn,cover_url,label_id,favorite_reason
  )
  VALUES(
   p_family,
   p_values->>'title',
   p_values->>'author',
   p_values->>'publisher',
   (p_values->>'publication_date')::date,
   p_values->>'isbn',
   p_values->>'cover_url',
   (p_values->>'label_id')::uuid,
   p_values->>'favorite_reason'
  ) RETURNING id INTO bid;
 ELSE
  UPDATE books SET
   title=p_values->>'title',
   author=p_values->>'author',
   publisher=p_values->>'publisher',
   publication_date=(p_values->>'publication_date')::date,
   isbn=p_values->>'isbn',
   cover_url=p_values->>'cover_url',
   label_id=(p_values->>'label_id')::uuid,
   favorite_reason=p_values->>'favorite_reason',
   updated_at=now()
  WHERE id=p_book AND family_id=p_family
  RETURNING id INTO bid;
 END IF;
 IF bid IS NULL THEN
  RAISE EXCEPTION 'Book not found';
 END IF;
 DELETE FROM book_authors
 WHERE book_id=bid AND family_id=p_family
 AND NOT(author_id=ANY(p_authors));

 FOREACH aid IN ARRAY p_authors LOOP
  INSERT INTO book_authors VALUES(p_family,bid,aid)
  ON CONFLICT DO NOTHING;
 END LOOP;

 DELETE FROM book_genres
 WHERE book_id=bid AND family_id=p_family;

 FOREACH gid IN ARRAY coalesce(p_genres,ARRAY[]::uuid[]) LOOP
  INSERT INTO book_genres VALUES(p_family,bid,gid)
  ON CONFLICT DO NOTHING;
 END LOOP;
 RETURN bid;
END;
$$;

CREATE FUNCTION public.save_shelf_book_v2(
 p_family uuid,
 p_book uuid,
 p_values jsonb,
 p_authors uuid[],
 p_genres uuid[],
 p_reading_log jsonb DEFAULT NULL::jsonb
)
RETURNS uuid
LANGUAGE plpgsql
SET search_path TO 'public'
AS $$
DECLARE bid uuid; normalized_isbn text; duplicate_id uuid;
BEGIN
 IF NOT coalesce(public.is_family_member(p_family),false) THEN
  RAISE EXCEPTION 'Access denied';
 END IF;
 IF coalesce(trim(p_values->>'title'),'')='' THEN
  RAISE EXCEPTION '書名は必須です';
 END IF;

 normalized_isbn:=nullif(
  regexp_replace(coalesce(p_values->>'isbn',''),'[[:space:]-]','','g'),''
 );

 IF normalized_isbn IS NOT NULL THEN
  PERFORM pg_advisory_xact_lock(
   hashtextextended(p_family::text||':'||normalized_isbn,0)
  );
  SELECT id INTO duplicate_id FROM public.books
  WHERE family_id=p_family
  AND regexp_replace(coalesce(isbn,''),'[[:space:]-]','','g')=normalized_isbn
  AND (p_book IS NULL OR id<>p_book)
  LIMIT 1;
  IF duplicate_id IS NOT NULL THEN
   RAISE EXCEPTION 'このISBNの本は登録済みです';
  END IF;
 END IF;

 bid:=public.save_shelf_book(
  p_family,p_book,
  p_values||jsonb_build_object('isbn',normalized_isbn),
  p_authors,p_genres
 );

 IF p_reading_log IS NOT NULL AND p_reading_log<>'null'::jsonb THEN
  INSERT INTO public.reading_logs(
   family_id,book_id,read_on,reading_method,
   favorite_quote,comment,recorded_by
  )
  VALUES(
   p_family,bid,
   (p_reading_log->>'read_on')::date,
   coalesce(p_reading_log->>'reading_method','read_to'),
   nullif(trim(p_reading_log->>'favorite_quote'),''),
   nullif(trim(p_reading_log->>'comment'),''),
   auth.uid()
  );
 END IF;
 RETURN bid;
END;
$$;

ALTER TABLE public.author_aliases ENABLE ROW LEVEL SECURITY;
CREATE POLICY "family_access" ON public.author_aliases FOR ALL TO authenticated USING (public.is_family_member(family_id)) WITH CHECK (public.is_family_member(family_id));
REVOKE ALL ON TABLE public.author_aliases FROM PUBLIC, anon, authenticated, service_role;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.author_aliases TO authenticated, service_role;

ALTER TABLE public.author_best_books ENABLE ROW LEVEL SECURITY;
CREATE POLICY "family_access" ON public.author_best_books FOR ALL TO authenticated USING (public.is_family_member(family_id)) WITH CHECK (public.is_family_member(family_id));
REVOKE ALL ON TABLE public.author_best_books FROM PUBLIC, anon, authenticated, service_role;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.author_best_books TO authenticated, service_role;

ALTER TABLE public.authors ENABLE ROW LEVEL SECURITY;
CREATE POLICY "family_access" ON public.authors FOR ALL TO authenticated USING (public.is_family_member(family_id)) WITH CHECK (public.is_family_member(family_id));
REVOKE ALL ON TABLE public.authors FROM PUBLIC, anon, authenticated, service_role;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.authors TO authenticated, service_role;

ALTER TABLE public.book_authors ENABLE ROW LEVEL SECURITY;
CREATE POLICY "family_access" ON public.book_authors FOR ALL TO authenticated USING (public.is_family_member(family_id)) WITH CHECK (public.is_family_member(family_id));
REVOKE ALL ON TABLE public.book_authors FROM PUBLIC, anon, authenticated, service_role;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.book_authors TO authenticated, service_role;

ALTER TABLE public.book_genres ENABLE ROW LEVEL SECURITY;
CREATE POLICY "family_access" ON public.book_genres FOR ALL TO authenticated USING (public.is_family_member(family_id)) WITH CHECK (public.is_family_member(family_id));
REVOKE ALL ON TABLE public.book_genres FROM PUBLIC, anon, authenticated, service_role;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.book_genres TO authenticated, service_role;

ALTER TABLE public.books ENABLE ROW LEVEL SECURITY;
CREATE POLICY "manage books" ON public.books FOR ALL TO authenticated USING (public.is_family_member(family_id)) WITH CHECK (public.is_family_member(family_id));
REVOKE ALL ON TABLE public.books FROM PUBLIC, anon, authenticated, service_role;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.books TO authenticated, service_role, anon;

ALTER TABLE public.families ENABLE ROW LEVEL SECURITY;
CREATE POLICY "view own family" ON public.families FOR SELECT TO authenticated USING (public.is_family_member(id));
REVOKE ALL ON TABLE public.families FROM PUBLIC, anon, authenticated, service_role;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.families TO authenticated, service_role, anon;

ALTER TABLE public.family_members ENABLE ROW LEVEL SECURITY;
CREATE POLICY "view family members" ON public.family_members FOR SELECT TO authenticated USING (public.is_family_member(family_id));
REVOKE ALL ON TABLE public.family_members FROM PUBLIC, anon, authenticated, service_role;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.family_members TO authenticated, service_role, anon;

ALTER TABLE public.favorites ENABLE ROW LEVEL SECURITY;
CREATE POLICY "manage favorites" ON public.favorites FOR ALL TO authenticated USING (public.is_family_member(family_id)) WITH CHECK (public.is_family_member(family_id));
REVOKE ALL ON TABLE public.favorites FROM PUBLIC, anon, authenticated, service_role;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.favorites TO authenticated, service_role, anon;

ALTER TABLE public.genres ENABLE ROW LEVEL SECURITY;
CREATE POLICY "family_access" ON public.genres FOR ALL TO authenticated USING (public.is_family_member(family_id)) WITH CHECK (public.is_family_member(family_id));
REVOKE ALL ON TABLE public.genres FROM PUBLIC, anon, authenticated, service_role;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.genres TO authenticated, service_role;

ALTER TABLE public.labels ENABLE ROW LEVEL SECURITY;
CREATE POLICY "family_access" ON public.labels FOR ALL TO authenticated USING (public.is_family_member(family_id)) WITH CHECK (public.is_family_member(family_id));
REVOKE ALL ON TABLE public.labels FROM PUBLIC, anon, authenticated, service_role;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.labels TO authenticated, service_role;

ALTER TABLE public.reading_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "manage reading logs" ON public.reading_logs FOR ALL TO authenticated USING (public.is_family_member(family_id)) WITH CHECK (public.is_family_member(family_id));
REVOKE ALL ON TABLE public.reading_logs FROM PUBLIC, anon, authenticated, service_role;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.reading_logs TO authenticated, service_role, anon;

ALTER TABLE public.top_100 ENABLE ROW LEVEL SECURITY;
CREATE POLICY "manage top 100" ON public.top_100 FOR ALL TO authenticated USING (public.is_family_member(family_id)) WITH CHECK (public.is_family_member(family_id));
REVOKE ALL ON TABLE public.top_100 FROM PUBLIC, anon, authenticated, service_role;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.top_100 TO authenticated, service_role, anon;

REVOKE ALL ON FUNCTION public.create_family(text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.create_family(text) TO anon, authenticated, service_role;

REVOKE ALL ON FUNCTION public.join_family(text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.join_family(text) TO anon, authenticated, service_role;

REVOKE ALL ON FUNCTION public.is_family_member(uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_family_member(uuid) TO anon, authenticated, service_role;

REVOKE ALL ON FUNCTION public.save_shelf_book(uuid,uuid,jsonb,uuid[],uuid[]) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.save_shelf_book(uuid,uuid,jsonb,uuid[],uuid[]) TO anon, authenticated, service_role;

REVOKE ALL ON FUNCTION public.save_shelf_book_v2(uuid,uuid,jsonb,uuid[],uuid[],jsonb) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.save_shelf_book_v2(uuid,uuid,jsonb,uuid[],uuid[],jsonb) TO anon, authenticated, service_role;

COMMIT;
