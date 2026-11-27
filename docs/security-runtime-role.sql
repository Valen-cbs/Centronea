-- Preparación opcional para ejecutar por el propietario en Neon SQL Editor.
-- NO cambia DATABASE_URL ni el rol actual, ni borra/modifica datos.
-- Puede ejecutarse nuevamente para actualizar las concesiones de un rol existente.
-- Las migraciones siguen usando la conexión del propietario.
BEGIN;
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'centronea_runtime') THEN
    CREATE ROLE centronea_runtime NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE
      NOREPLICATION NOBYPASSRLS;
  END IF;
END;
$$;
GRANT USAGE ON SCHEMA public TO centronea_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.autos TO centronea_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.admin_operation_receipts TO centronea_runtime;
GRANT SELECT, INSERT, UPDATE ON TABLE public.configuracion,
  public.media_cleanup_jobs, public.flyer_analysis_jobs, public.ai_model_policy,
  public.ai_catalog_reports TO centronea_runtime;
GRANT SELECT ON TABLE public.ai_usage_daily TO centronea_runtime;
GRANT INSERT, DELETE ON TABLE public.chat_logs, public.ai_usage_events TO centronea_runtime;
GRANT SELECT (id, creado_en) ON TABLE public.chat_logs TO centronea_runtime;
GRANT SELECT (id, created_at) ON TABLE public.ai_usage_events TO centronea_runtime;
GRANT USAGE ON SEQUENCE public.media_cleanup_jobs_id_seq,
  public.flyer_analysis_jobs_id_seq, public.chat_logs_id_seq TO centronea_runtime;
GRANT EXECUTE ON FUNCTION public.auto_photo_urls(text[], jsonb),
  public.bump_catalog_revision() TO centronea_runtime;
COMMIT;

-- Para activarlo: habilitar LOGIN y asignar una contraseña aleatoria mediante
-- el canal seguro del operador; cambiar DATABASE_URL en Vercel, verificar las
-- operaciones en staging y desplegar. No conceder neon_superuser ni membresías
-- del propietario. Este rol conserva DML administrativo: una credencial robada
-- todavía permite cambiar datos, pero no concede propiedad ni permisos DDL.
