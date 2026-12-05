BEGIN;

DO $$
BEGIN
  IF current_user <> 'postgres' OR NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_roles
    WHERE rolname = 'postgres' AND (rolsuper OR rolbypassrls)
  ) THEN
    RAISE EXCEPTION '監査済みの postgres ロールで実行してください';
  END IF;

  IF NOT pg_catalog.has_table_privilege('postgres', 'public.families', 'SELECT')
     OR NOT pg_catalog.has_table_privilege('postgres', 'public.families', 'INSERT')
     OR NOT pg_catalog.has_table_privilege('postgres', 'public.families', 'UPDATE')
     OR NOT pg_catalog.has_table_privilege('postgres', 'public.family_members', 'SELECT')
     OR NOT pg_catalog.has_table_privilege('postgres', 'public.family_members', 'INSERT')
     OR NOT pg_catalog.has_schema_privilege('postgres', 'auth', 'USAGE')
     OR NOT pg_catalog.has_function_privilege('postgres', 'auth.uid()', 'EXECUTE')
     OR NOT pg_catalog.has_schema_privilege('authenticated', 'public', 'USAGE') THEN
    RAISE EXCEPTION '家族本棚 RPC に必要な実効権限がありません';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM (VALUES ('public.create_family(text)'), ('public.join_family(text)'),
                 ('public.is_family_member(uuid)')) AS f(signature)
    LEFT JOIN pg_catalog.pg_proc AS p ON p.oid = pg_catalog.to_regprocedure(f.signature)
    WHERE p.oid IS NULL OR p.proowner <> 'postgres'::regrole OR NOT p.prosecdef
       OR NOT pg_catalog.has_function_privilege('authenticated', p.oid, 'EXECUTE')
  ) THEN
    RAISE EXCEPTION '既存の家族本棚 RPC の所有者・実行権限が想定と一致しません';
  END IF;
END;
$$;

-- RLS の対象外となる TRUNCATE を含め、クライアントの直接権限を縮小する。
REVOKE ALL PRIVILEGES ON TABLE public.families, public.family_members
  FROM PUBLIC, anon, authenticated;
REVOKE ALL PRIVILEGES (id, name, invite_code, created_by, created_at)
  ON TABLE public.families FROM PUBLIC, anon, authenticated;
REVOKE ALL PRIVILEGES (family_id, user_id, role)
  ON TABLE public.family_members FROM PUBLIC, anon, authenticated;
GRANT SELECT (id, name) ON TABLE public.families TO authenticated;
GRANT SELECT (family_id, user_id, role) ON TABLE public.family_members TO authenticated;

CREATE FUNCTION public.rename_family(p_family_id uuid, p_name text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_name text := pg_catalog.regexp_replace(p_name, '^[[:space:]　]+|[[:space:]　]+$', '', 'g');
BEGIN
  IF v_name IS NULL OR pg_catalog.char_length(v_name) NOT BETWEEN 1 AND 100 THEN
    RAISE EXCEPTION '家族本棚名は1～100文字で入力してください' USING ERRCODE = '22023';
  END IF;

  UPDATE public.families AS f
  SET name = v_name
  WHERE f.id = p_family_id
    AND EXISTS (
      SELECT 1
      FROM public.family_members AS m
      WHERE m.family_id = f.id
        AND m.user_id = auth.uid()
        AND m.role = 'owner'
    )
  RETURNING f.name INTO v_name;

  IF NOT FOUND THEN
    RAISE EXCEPTION '家族本棚の管理権限がありません' USING ERRCODE = '42501';
  END IF;

  RETURN v_name;
END;
$$;

CREATE FUNCTION public.get_family_invite_code(p_family_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_invite_code text;
BEGIN
  SELECT f.invite_code INTO v_invite_code
  FROM public.families AS f
  WHERE f.id = p_family_id
    AND EXISTS (
      SELECT 1
      FROM public.family_members AS m
      WHERE m.family_id = f.id
        AND m.user_id = auth.uid()
        AND m.role = 'owner'
    );

  IF NOT FOUND THEN
    RAISE EXCEPTION '家族本棚の管理権限がありません' USING ERRCODE = '42501';
  END IF;

  RETURN v_invite_code;
END;
$$;

REVOKE ALL ON FUNCTION public.rename_family(uuid, text) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.get_family_invite_code(uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.rename_family(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_family_invite_code(uuid) TO authenticated;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM (VALUES ('anon'), ('authenticated')) AS r(role_name)
    CROSS JOIN (VALUES ('public.families'::regclass), ('public.family_members'::regclass)) AS t(table_id)
    WHERE pg_catalog.has_table_privilege(r.role_name, t.table_id, 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')
       OR pg_catalog.has_any_column_privilege(r.role_name, t.table_id, 'INSERT, UPDATE, REFERENCES')
       OR CASE WHEN pg_catalog.current_setting('server_version_num')::integer >= 170000
            THEN pg_catalog.has_table_privilege(r.role_name, t.table_id, 'MAINTAIN')
            ELSE false
          END
  ) THEN
    RAISE EXCEPTION '家族関連テーブルに不要な実効権限が残っています';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM (VALUES ('anon'), ('authenticated')) AS r(role_name)
    JOIN pg_catalog.pg_attribute AS a
      ON a.attrelid IN ('public.families'::regclass, 'public.family_members'::regclass)
     AND a.attnum > 0 AND NOT a.attisdropped
    WHERE pg_catalog.has_column_privilege(r.role_name, a.attrelid, a.attnum, 'SELECT')
      IS DISTINCT FROM (
        r.role_name = 'authenticated'
        AND CASE WHEN a.attrelid = 'public.families'::regclass
          THEN a.attname IN ('id', 'name')
          ELSE a.attname IN ('family_id', 'user_id', 'role')
        END
      )
  ) THEN
    RAISE EXCEPTION '家族関連テーブルの列の実効 SELECT 権限が想定と一致しません';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_class
    WHERE oid = 'public.families'::regclass AND relrowsecurity
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_class
    WHERE oid = 'public.family_members'::regclass AND relrowsecurity
  ) THEN
    RAISE EXCEPTION '家族関連テーブルの RLS が無効です';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM (VALUES ('public.rename_family(uuid,text)'::regprocedure),
                 ('public.get_family_invite_code(uuid)'::regprocedure)) AS f(function_id)
    JOIN pg_catalog.pg_proc AS p ON p.oid = f.function_id
    WHERE p.proowner <> 'postgres'::regrole OR NOT p.prosecdef
       OR pg_catalog.has_function_privilege('anon', p.oid, 'EXECUTE')
       OR pg_catalog.has_function_privilege('service_role', p.oid, 'EXECUTE')
       OR NOT pg_catalog.has_function_privilege('authenticated', p.oid, 'EXECUTE')
       OR EXISTS (
         SELECT 1
         FROM pg_catalog.aclexplode(COALESCE(p.proacl, pg_catalog.acldefault('f', p.proowner))) AS a
         WHERE a.privilege_type = 'EXECUTE'
           AND a.grantee <> p.proowner
           AND (a.grantee <> 'authenticated'::regrole OR a.is_grantable)
       )
  ) THEN
    RAISE EXCEPTION '新規の家族本棚 RPC の所有者・実行権限が想定と一致しません';
  END IF;
END;
$$;

COMMIT;
