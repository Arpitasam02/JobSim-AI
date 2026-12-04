export type PostgresConnectionOptions = {
  connectionString: string;
  ssl?: { rejectUnauthorized: boolean };
};

export function postgresConnectionOptions(
  connectionString: string | undefined,
  variableName?: string,
): PostgresConnectionOptions;

export function seedConnectionOptions(
  connectionString: string | undefined,
  variableName?: string,
): PostgresConnectionOptions;

export function directEndpointUrl(connectionString: string): string;
