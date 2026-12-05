-- Repite 900 para las tablas creadas despues (600+): RLS activo y sin politicas en todas las tablas de `public`.
-- La API REST de Supabase (roles anon/authenticated) no puede leer nada; la aplicacion entra con el rol de base de datos
-- (postgres), que no esta sujeto a RLS, asi que su funcionamiento no cambia.
DO $$
DECLARE t record;
BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t.tablename);
  END LOOP;
END $$;
