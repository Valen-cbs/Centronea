DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'centronea_runtime') THEN
    GRANT DELETE ON TABLE admin_operation_receipts TO centronea_runtime;
  END IF;
END;
$$;
