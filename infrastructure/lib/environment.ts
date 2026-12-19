export interface UshmaEnvironment {
  readonly stage: string;
  readonly stackName: string;
  readonly region: string;
  readonly callbackUrls: string[];
  readonly logoutUrls: string[];
  readonly webOrigins: string[];
  readonly proofRetentionDays: number;
  readonly apiRateLimit: number;
  readonly apiBurstLimit: number;
  readonly enablePointInTimeRecovery: boolean;
}

function requiredList(env: NodeJS.ProcessEnv, name: string): string[] {
  const value = env[name];
  if (!value) {
    throw new Error(`${name} is required. Supply comma-separated exact URLs.`);
  }
  const values = value.split(',').map((item) => item.trim()).filter(Boolean);
  if (values.length === 0) throw new Error(`${name} must contain at least one URL.`);
  for (const item of values) {
    let url: URL;
    try {
      url = new URL(item);
    } catch {
      throw new Error(`${name} contains an invalid URL: ${item}`);
    }
    const localHttp = url.protocol === 'http:' && (url.hostname === 'localhost' || url.hostname === '127.0.0.1');
    if (url.protocol !== 'https:' && !localHttp) throw new Error(`${name} URLs must use HTTPS (HTTP is allowed only for localhost).`);
    if (url.username || url.password || item.includes('*')) throw new Error(`${name} URLs cannot contain credentials or wildcard origins.`);
    if (name === 'USHMA_WEB_ORIGINS' && url.origin !== item) {
      throw new Error(`${name} must contain origins only (scheme, host, and optional port).`);
    }
  }
  return values;
}

export function loadEnvironment(env: NodeJS.ProcessEnv): UshmaEnvironment {
  const stage = env.USHMA_STAGE ?? 'dev';
  if (!/^[a-z][a-z0-9-]{1,15}$/.test(stage)) {
    throw new Error('USHMA_STAGE must be 2–16 lowercase letters, numbers, or hyphens and start with a letter.');
  }
  const proofRetentionDays = Number(env.USHMA_PROOF_RETENTION_DAYS);
  if (!Number.isInteger(proofRetentionDays) || proofRetentionDays < 1 || proofRetentionDays > 3650) {
    throw new Error('USHMA_PROOF_RETENTION_DAYS must be an integer from 1 to 3650.');
  }
  const apiRateLimit = Number(env.USHMA_API_RATE_LIMIT);
  const apiBurstLimit = Number(env.USHMA_API_BURST_LIMIT);
  if (!Number.isFinite(apiRateLimit) || apiRateLimit <= 0) {
    throw new Error('USHMA_API_RATE_LIMIT must be a positive number.');
  }
  if (!Number.isInteger(apiBurstLimit) || apiBurstLimit < 1) {
    throw new Error('USHMA_API_BURST_LIMIT must be a positive integer.');
  }
  if (env.USHMA_ENABLE_PITR !== undefined && !['true', 'false'].includes(env.USHMA_ENABLE_PITR)) {
    throw new Error('USHMA_ENABLE_PITR must be true or false.');
  }

  return {
    stage,
    stackName: `UshmaBackend-${stage}`,
    region: 'ap-south-1',
    callbackUrls: requiredList(env, 'USHMA_COGNITO_CALLBACK_URLS'),
    logoutUrls: requiredList(env, 'USHMA_COGNITO_LOGOUT_URLS'),
    webOrigins: requiredList(env, 'USHMA_WEB_ORIGINS'),
    proofRetentionDays,
    apiRateLimit,
    apiBurstLimit,
    enablePointInTimeRecovery: env.USHMA_ENABLE_PITR === 'true',
  };
}
