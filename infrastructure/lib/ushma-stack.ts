import { CfnOutput, Stack, StackProps, Tags } from 'aws-cdk-lib';
import { UserPool, UserPoolClient, UserPoolOperation, UserPoolResourceServer, ResourceServerScope, UserPoolGroup, AccountRecovery, OAuthScope } from 'aws-cdk-lib/aws-cognito';
import { HttpApi, HttpMethod, CorsHttpMethod, PayloadFormatVersion, HttpStage } from 'aws-cdk-lib/aws-apigatewayv2';
import { HttpJwtAuthorizer } from 'aws-cdk-lib/aws-apigatewayv2-authorizers';
import { HttpLambdaIntegration } from 'aws-cdk-lib/aws-apigatewayv2-integrations';
import { BlockPublicAccess, Bucket, BucketEncryption, ObjectOwnership, HttpMethods, LifecycleRule } from 'aws-cdk-lib/aws-s3';
import { Duration, RemovalPolicy } from 'aws-cdk-lib';
import { Construct } from 'constructs';
import { BackendFunctionsConstruct } from './backend-functions';
import { DomainTablesConstruct } from './dynamodb-tables';
import { UshmaEnvironment } from './environment';
import { commonTags, resourceName } from './resource-names';

export interface UshmaStackProps extends StackProps {
  readonly environment: UshmaEnvironment;
}

export class UshmaStack extends Stack {
  constructor(scope: Construct, id: string, props: UshmaStackProps) {
    super(scope, id, props);
    const { environment } = props;
    for (const [key, value] of Object.entries(commonTags(environment.stage))) Tags.of(this).add(key, value);

    const userPool = new UserPool(this, 'UserPool', {
      userPoolName: resourceName(environment.stage, 'users'),
      signInAliases: { email: true },
      selfSignUpEnabled: true,
      autoVerify: { email: true },
      accountRecovery: AccountRecovery.EMAIL_ONLY,
      passwordPolicy: {
        minLength: 12,
        requireLowercase: true,
        requireUppercase: true,
        requireDigits: true,
        requireSymbols: true,
        tempPasswordValidity: Duration.days(7),
      },
      userVerification: { emailSubject: 'Verify your Ushma account', emailBody: 'Your verification code is {####}.' },
      signInCaseSensitive: false,
      removalPolicy: RemovalPolicy.RETAIN,
    });
    new UserPoolGroup(this, 'AdminsGroup', { userPool, groupName: 'ADMINS', description: 'Operator-managed administrator membership.' });

    const readScope = new ResourceServerScope({ scopeName: 'read', scopeDescription: 'Read Ushma API resources.' });
    const writeScope = new ResourceServerScope({ scopeName: 'write', scopeDescription: 'Write Ushma API resources.' });
    const apiServer = new UserPoolResourceServer(this, 'ApiResourceServer', {
      userPool,
      identifier: 'ushma-api',
      userPoolResourceServerName: 'Ushma API',
      scopes: [
        readScope,
        writeScope,
      ],
    });
    const appClient = new UserPoolClient(this, 'WebAppClient', {
      userPool,
      userPoolClientName: resourceName(environment.stage, 'web-server-client'),
      generateSecret: true,
      preventUserExistenceErrors: true,
      enableTokenRevocation: true,
      authFlows: { userPassword: false, userSrp: false, adminUserPassword: false, custom: false },
      oAuth: {
        flows: { authorizationCodeGrant: true },
        scopes: [OAuthScope.OPENID, OAuthScope.EMAIL, OAuthScope.resourceServer(apiServer, readScope), OAuthScope.resourceServer(apiServer, writeScope)],
        callbackUrls: environment.callbackUrls,
        logoutUrls: environment.logoutUrls,
      },
      accessTokenValidity: Duration.minutes(15),
      idTokenValidity: Duration.minutes(15),
      refreshTokenValidity: Duration.days(30),
    });

    const tables = new DomainTablesConstruct(this, 'DomainTables', environment).tables;
    const proofBucket = new Bucket(this, 'DeliveryProofBucket', {
      bucketName: resourceName(environment.stage, 'delivery-proof'),
      blockPublicAccess: BlockPublicAccess.BLOCK_ALL,
      encryption: BucketEncryption.S3_MANAGED,
      enforceSSL: true,
      objectOwnership: ObjectOwnership.BUCKET_OWNER_ENFORCED,
      versioned: false,
      cors: [{
        allowedOrigins: environment.webOrigins,
        allowedMethods: [HttpMethods.POST, HttpMethods.GET, HttpMethods.HEAD],
        allowedHeaders: ['content-type', 'x-amz-*', 'x-amz-checksum-*'],
        exposedHeaders: ['ETag'],
        maxAge: 600,
      }],
      lifecycleRules: [{
        id: 'ExpireDeliveryProof',
        enabled: true,
        prefix: 'proof/',
        expiration: Duration.days(environment.proofRetentionDays),
      } as LifecycleRule],
      removalPolicy: RemovalPolicy.RETAIN,
      autoDeleteObjects: false,
    });

    const functions = new BackendFunctionsConstruct(this, 'BackendFunctions', environment, tables, proofBucket.bucketArn).functions;
    userPool.addTrigger(UserPoolOperation.POST_CONFIRMATION, functions.profileBootstrap);

    const issuer = `https://cognito-idp.${environment.region}.amazonaws.com/${userPool.userPoolId}`;
    const authorizer = new HttpJwtAuthorizer('CognitoJwtAuthorizer', issuer, {
      jwtAudience: [appClient.userPoolClientId],
    });
    const api = new HttpApi(this, 'BackendApi', {
      apiName: resourceName(environment.stage, 'api'),
      description: 'Authenticated Ushma backend API foundation.',
      createDefaultStage: false,
      corsPreflight: {
        allowOrigins: environment.webOrigins,
        allowMethods: [CorsHttpMethod.GET, CorsHttpMethod.POST, CorsHttpMethod.PATCH, CorsHttpMethod.OPTIONS],
        allowHeaders: ['authorization', 'content-type', 'idempotency-key', 'if-match'],
        maxAge: Duration.minutes(10),
      },
    });
    new HttpStage(this, 'DefaultApiStage', {
      httpApi: api,
      stageName: '$default',
      autoDeploy: true,
      throttle: { rateLimit: environment.apiRateLimit, burstLimit: environment.apiBurstLimit },
    });
    const integrate = (path: string, method: HttpMethod, fn: typeof functions.donations, scope: 'read' | 'write'): void => {
      api.addRoutes({
        path,
        methods: [method],
        integration: new HttpLambdaIntegration(`${fn.node.id}${method}${path.replace(/[^A-Za-z0-9]/g, '')}`, fn, {
          payloadFormatVersion: PayloadFormatVersion.VERSION_2_0,
          scopePermissionToRoute: true,
        }),
        authorizer,
        authorizationScopes: [`ushma-api/${scope}`],
      });
    };

    integrate('/donations', HttpMethod.GET, functions.donations, 'read');
    integrate('/donations', HttpMethod.POST, functions.donations, 'write');
    integrate('/shelter-requests', HttpMethod.GET, functions.shelterRequests, 'read');
    integrate('/shelter-requests', HttpMethod.POST, functions.shelterRequests, 'write');
    integrate('/inventory', HttpMethod.GET, functions.matcher, 'read');
    integrate('/assignments', HttpMethod.GET, functions.matcher, 'read');
    integrate('/reservations', HttpMethod.POST, functions.reservations, 'write');
    integrate('/reservations/{id}/cancel', HttpMethod.POST, functions.reservations, 'write');
    integrate('/deliveries', HttpMethod.GET, functions.deliveries, 'read');
    integrate('/deliveries', HttpMethod.POST, functions.deliveries, 'write');
    integrate('/deliveries/{id}', HttpMethod.PATCH, functions.deliveries, 'write');
    integrate('/deliveries/{id}/confirm', HttpMethod.POST, functions.deliveries, 'write');
    integrate('/deliveries/{id}/proof-upload', HttpMethod.POST, functions.proof, 'write');
    integrate('/deliveries/{id}/proof-upload/finalize', HttpMethod.POST, functions.proof, 'write');

    new CfnOutput(this, 'Region', { value: environment.region });
    new CfnOutput(this, 'UserPoolId', { value: userPool.userPoolId });
    new CfnOutput(this, 'UserPoolClientId', { value: appClient.userPoolClientId });
    new CfnOutput(this, 'ApiUrl', { value: api.apiEndpoint });
    new CfnOutput(this, 'ProofBucketName', { value: proofBucket.bucketName });
    new CfnOutput(this, 'ApiScopes', { value: `${apiServer.userPoolResourceServerId}/read,${apiServer.userPoolResourceServerId}/write` });
  }
}
