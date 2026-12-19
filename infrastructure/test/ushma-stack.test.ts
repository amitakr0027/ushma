import assert from 'node:assert/strict';
import test from 'node:test';
import path from 'node:path';
import { App, Stack } from 'aws-cdk-lib';
import { Match, Template } from 'aws-cdk-lib/assertions';
import { loadEnvironment, UshmaEnvironment } from '../lib/environment';
import { UshmaStack } from '../lib/ushma-stack';

const environment: UshmaEnvironment = {
  stage: 'test',
  stackName: 'UshmaBackend-test',
  region: 'ap-south-1',
  callbackUrls: ['http://localhost:3000/api/auth/callback/cognito'],
  logoutUrls: ['http://localhost:3000/'],
  webOrigins: ['http://localhost:3000'],
  proofRetentionDays: 365,
  apiRateLimit: 10,
  apiBurstLimit: 20,
  enablePointInTimeRecovery: false,
};

test('requires exact local or HTTPS environment URLs and explicit proof retention', () => {
  const base = {
    USHMA_COGNITO_CALLBACK_URLS: 'http://localhost:3000/api/auth/callback/cognito',
    USHMA_COGNITO_LOGOUT_URLS: 'http://localhost:3000/',
    USHMA_WEB_ORIGINS: 'http://localhost:3000',
    USHMA_PROOF_RETENTION_DAYS: '365',
    USHMA_API_RATE_LIMIT: '10',
    USHMA_API_BURST_LIMIT: '20',
  };
  assert.equal(loadEnvironment(base).region, 'ap-south-1');
  assert.throws(() => loadEnvironment({ ...base, USHMA_WEB_ORIGINS: '*' }), /invalid URL|wildcard/);
  assert.throws(() => loadEnvironment({ ...base, USHMA_WEB_ORIGINS: 'https://example.com/path' }), /origins only/);
  assert.throws(() => loadEnvironment({ ...base, USHMA_PROOF_RETENTION_DAYS: '0' }), /RETENTION_DAYS/);
  assert.throws(() => loadEnvironment({ ...base, USHMA_API_RATE_LIMIT: '0' }), /API_RATE_LIMIT/);
});

function synth() {
  const app = new App({ outdir: path.resolve(__dirname, '../cdk.out/test') });
  const stack = new UshmaStack(app, environment.stackName, {
    env: { account: '111111111111', region: environment.region },
    environment,
  });
  return { stack, template: Template.fromStack(stack) };
}

const fixture = synth();

test('pins stack region and applies common resource tags', () => {
  const { stack, template } = fixture;
  assert.equal(Stack.of(stack).region, 'ap-south-1');
  template.hasResourceProperties('AWS::DynamoDB::Table', {
    Tags: Match.arrayWith([Match.objectLike({ Key: 'Application', Value: 'Ushma' })]),
  });
});

test('configures email Cognito and confidential OAuth code client with PKCE-compatible scopes', () => {
  const { template } = fixture;
  template.hasResourceProperties('AWS::Cognito::UserPool', {
    UsernameAttributes: ['email'],
    AutoVerifiedAttributes: ['email'],
    AccountRecoverySetting: { RecoveryMechanisms: [{ Name: 'verified_email', Priority: 1 }] },
    Policies: { PasswordPolicy: { MinimumLength: 12, RequireLowercase: true, RequireUppercase: true, RequireNumbers: true, RequireSymbols: true } },
  });
  template.hasResourceProperties('AWS::Cognito::UserPoolClient', {
    GenerateSecret: true,
    AllowedOAuthFlows: ['code'],
    AllowedOAuthFlowsUserPoolClient: true,
    ExplicitAuthFlows: ['ALLOW_REFRESH_TOKEN_AUTH'],
    CallbackURLs: environment.callbackUrls,
    LogoutURLs: environment.logoutUrls,
    PreventUserExistenceErrors: 'ENABLED',
  });
  const client = Object.values(template.findResources('AWS::Cognito::UserPoolClient'))[0] as any;
  assert.deepEqual(client.Properties.AllowedOAuthScopes.slice(0, 2), ['openid', 'email']);
  assert.equal(client.Properties.AllowedOAuthScopes.length, 4);
  const customScopes = client.Properties.AllowedOAuthScopes.slice(2);
  assert.ok(JSON.stringify(customScopes[0]).includes('read'));
  assert.ok(JSON.stringify(customScopes[1]).includes('write'));
  template.hasResourceProperties('AWS::Cognito::UserPoolResourceServer', {
    Identifier: 'ushma-api',
    Scopes: [
      { ScopeName: 'read', ScopeDescription: 'Read Ushma API resources.' },
      { ScopeName: 'write', ScopeDescription: 'Write Ushma API resources.' },
    ],
  });
});

test('synthesizes the seven exact DynamoDB base keys and documented GSI key names', () => {
  const { template } = fixture;
  const expectedIndexes: Record<string, string[]> = {
    'ushma-test-users': ['GSI1'],
    'ushma-test-donations': ['GSI1', 'GSI2'],
    'ushma-test-inventory': ['GSI1', 'GSI2'],
    'ushma-test-shelterrequests': ['GSI1', 'GSI2'],
    'ushma-test-reservations': ['GSI1', 'GSI2', 'GSI3'],
    'ushma-test-deliveries': ['GSI1', 'GSI2', 'GSI3'],
    'ushma-test-idempotency': [],
  };
  const tables = template.findResources('AWS::DynamoDB::Table');
  assert.equal(Object.keys(tables).length, 7);
  for (const [logicalId, resource] of Object.entries(tables)) {
    const properties = resource.Properties as Record<string, any>;
    const tableName = properties.TableName as string;
    const expected = expectedIndexes[tableName];
    assert.ok(expected, `unexpected table ${tableName}`);
    assert.deepEqual(properties.KeySchema, [
      { AttributeName: 'PK', KeyType: 'HASH' },
      { AttributeName: 'SK', KeyType: 'RANGE' },
    ], logicalId);
    assert.equal(properties.BillingMode, 'PAY_PER_REQUEST');
    assert.equal(properties.DeletionProtectionEnabled, true);
    assert.deepEqual((properties.GlobalSecondaryIndexes ?? []).map((index: any) => index.IndexName).sort(), expected.sort());
    for (const index of properties.GlobalSecondaryIndexes ?? []) {
      assert.deepEqual(index.KeySchema, [
        { AttributeName: `GSI${index.IndexName.slice(-1)}PK`, KeyType: 'HASH' },
        { AttributeName: `GSI${index.IndexName.slice(-1)}SK`, KeyType: 'RANGE' },
      ]);
    }
  }
  assert.equal(Object.values(tables).some((resource: any) => 'TimeToLiveSpecification' in resource.Properties), false);
});

test('keeps S3 private, encrypted, TLS-only and retention-limited', () => {
  const { template } = fixture;
  template.hasResourceProperties('AWS::S3::Bucket', {
    PublicAccessBlockConfiguration: {
      BlockPublicAcls: true,
      BlockPublicPolicy: true,
      IgnorePublicAcls: true,
      RestrictPublicBuckets: true,
    },
    BucketEncryption: { ServerSideEncryptionConfiguration: [{ ServerSideEncryptionByDefault: { SSEAlgorithm: 'AES256' } }] },
    OwnershipControls: { Rules: [{ ObjectOwnership: 'BucketOwnerEnforced' }] },
    CorsConfiguration: { CorsRules: [Match.objectLike({ AllowedOrigins: environment.webOrigins, AllowedMethods: ['POST', 'GET', 'HEAD'] })] },
    LifecycleConfiguration: { Rules: [Match.objectLike({ Prefix: 'proof/', ExpirationInDays: 365 })] },
  });
  template.hasResourceProperties('AWS::S3::BucketPolicy', {
    PolicyDocument: { Statement: [Match.objectLike({ Effect: 'Deny', Condition: { Bool: { 'aws:SecureTransport': 'false' } } })] },
  });
});

test('requires JWT authorizer and a resource-server scope on every API route', () => {
  const { template } = fixture;
  template.hasResourceProperties('AWS::ApiGatewayV2::Stage', {
    StageName: '$default',
    AutoDeploy: true,
    DefaultRouteSettings: { ThrottlingBurstLimit: 20, ThrottlingRateLimit: 10 },
  });
  template.hasResourceProperties('AWS::ApiGatewayV2::Api', {
    ProtocolType: 'HTTP',
    CorsConfiguration: { AllowOrigins: environment.webOrigins },
  });
  template.hasResourceProperties('AWS::ApiGatewayV2::Authorizer', {
    AuthorizerType: 'JWT',
    IdentitySource: ['$request.header.Authorization'],
    JwtConfiguration: { Audience: [Match.anyValue()], Issuer: Match.anyValue() },
  });
  const routes = template.findResources('AWS::ApiGatewayV2::Route');
  assert.equal(Object.keys(routes).length, 14);
  for (const route of Object.values(routes) as any[]) {
    assert.equal(route.Properties.AuthorizationType, 'JWT');
    assert.ok(route.Properties.AuthorizerId);
    assert.match(route.Properties.AuthorizationScopes.join(','), /^ushma-api\/(read|write)$/);
  }
});

test('limits Lambda data and proof IAM resources and has no broad DynamoDB or bucket listing grants', () => {
  const { template } = fixture;
  const policies = template.findResources('AWS::IAM::Policy');
  const statements = Object.values(policies).flatMap((policy: any) => policy.Properties.PolicyDocument.Statement);
  assert.ok(statements.length > 0);
  for (const statement of statements) {
    const actions = (Array.isArray(statement.Action) ? statement.Action : [statement.Action]) as string[];
    assert.ok(actions.every((action) => action !== 'dynamodb:*' && action !== 's3:*'));
    assert.ok(!actions.includes('s3:ListBucket'));
    const resources = (Array.isArray(statement.Resource) ? statement.Resource : [statement.Resource]) as any[];
    if (actions.some((action) => action.startsWith('dynamodb:') || action.startsWith('s3:'))) {
      assert.ok(resources.every((resource) => resource !== '*'));
    }
    if (actions.some((action) => action.startsWith('s3:'))) {
      assert.ok(resources.every((resource) => JSON.stringify(resource).includes('/proof/*')));
    }
  }
});
