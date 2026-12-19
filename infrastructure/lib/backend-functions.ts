import { Duration } from 'aws-cdk-lib';
import { Effect, PolicyStatement } from 'aws-cdk-lib/aws-iam';
import { NodejsFunction, NodejsFunctionProps } from 'aws-cdk-lib/aws-lambda-nodejs';
import { Runtime } from 'aws-cdk-lib/aws-lambda';
import { Construct } from 'constructs';
import { DomainTables } from './dynamodb-tables';
import { UshmaEnvironment } from './environment';
import { resourceName } from './resource-names';

export interface BackendFunctions {
  readonly profileBootstrap: NodejsFunction;
  readonly users: NodejsFunction;
  readonly donations: NodejsFunction;
  readonly shelterRequests: NodejsFunction;
  readonly matcher: NodejsFunction;
  readonly reservations: NodejsFunction;
  readonly deliveries: NodejsFunction;
  readonly proof: NodejsFunction;
}

export class BackendFunctionsConstruct extends Construct {
  public readonly functions: BackendFunctions;

  constructor(
    scope: Construct,
    id: string,
    environment: UshmaEnvironment,
    tables: DomainTables,
    proofBucketArn: string,
  ) {
    super(scope, id);
    const entry = `${__dirname}/../functions/handlers.ts`;
    const common: NodejsFunctionProps = {
      entry,
      runtime: Runtime.NODEJS_22_X,
      memorySize: 256,
      timeout: Duration.seconds(10),
      environment: { USHMA_STAGE: environment.stage },
      bundling: { minify: true, sourceMap: true, target: 'node22' },
    };
    const create = (name: string, handler = 'handler'): NodejsFunction => new NodejsFunction(this, `${name}Function`, {
      ...common,
      functionName: resourceName(environment.stage, name.toLowerCase()),
      handler,
    });
    const allow = (fn: NodejsFunction, actions: string[], resources: string[]): void => {
      fn.addToRolePolicy(new PolicyStatement({ effect: Effect.ALLOW, actions, resources }));
    };
    const tableArn = (...selected: (keyof DomainTables)[]): string[] => selected.map((key) => tables[key].tableArn);
    const tableAndIndexArns = (...selected: (keyof DomainTables)[]): string[] => selected.flatMap((key) => {
      const arn = tables[key].tableArn;
      return [arn, `${arn}/index/*`];
    });
    const transact = 'dynamodb:TransactWriteItems';

    const profileBootstrap = create('ProfileBootstrap', 'postConfirmation');
    allow(profileBootstrap, ['dynamodb:PutItem'], tableArn('users'));

    const users = create('UsersApi');
    allow(users, ['dynamodb:GetItem'], tableArn('users'));

    const donations = create('DonationsApi');
    allow(donations, ['dynamodb:GetItem'], tableArn('users', 'donations', 'inventory', 'idempotency'));
    allow(donations, ['dynamodb:Query'], tableAndIndexArns('donations'));
    allow(donations, ['dynamodb:PutItem'], tableArn('donations', 'inventory', 'idempotency'));
    allow(donations, [transact], tableArn('donations', 'inventory', 'idempotency'));

    const shelterRequests = create('ShelterRequestsApi');
    allow(shelterRequests, ['dynamodb:GetItem'], tableArn('users', 'shelterRequests', 'idempotency'));
    allow(shelterRequests, ['dynamodb:Query'], tableAndIndexArns('shelterRequests'));
    allow(shelterRequests, ['dynamodb:PutItem', 'dynamodb:UpdateItem'], tableArn('shelterRequests', 'idempotency'));
    allow(shelterRequests, [transact], tableArn('shelterRequests', 'idempotency'));

    const matcher = create('MatcherApi');
    allow(matcher, ['dynamodb:GetItem'], tableArn('users'));
    allow(matcher, ['dynamodb:Query'], tableAndIndexArns('inventory', 'shelterRequests'));

    const reservations = create('ReservationsApi');
    allow(reservations, ['dynamodb:GetItem'], tableArn('users', 'inventory', 'shelterRequests', 'reservations', 'deliveries', 'idempotency'));
    allow(reservations, ['dynamodb:Query'], tableAndIndexArns('reservations'));
    allow(reservations, ['dynamodb:PutItem', 'dynamodb:UpdateItem', 'dynamodb:DeleteItem'], tableArn('inventory', 'shelterRequests', 'reservations', 'deliveries', 'idempotency'));
    allow(reservations, [transact], tableArn('inventory', 'shelterRequests', 'reservations', 'deliveries', 'idempotency'));

    const deliveries = create('DeliveriesApi');
    allow(deliveries, ['dynamodb:GetItem'], tableArn('users', 'reservations', 'deliveries', 'shelterRequests', 'idempotency'));
    allow(deliveries, ['dynamodb:Query'], tableAndIndexArns('deliveries'));
    allow(deliveries, ['dynamodb:PutItem', 'dynamodb:UpdateItem'], tableArn('reservations', 'deliveries', 'shelterRequests', 'idempotency'));
    allow(deliveries, [transact], tableArn('reservations', 'deliveries', 'shelterRequests', 'idempotency'));

    const proof = create('DeliveryProofApi');
    allow(proof, ['dynamodb:GetItem'], tableArn('users', 'reservations', 'deliveries'));
    allow(proof, ['dynamodb:UpdateItem'], tableArn('deliveries'));
    allow(proof, ['s3:PutObject', 's3:GetObject'], [`${proofBucketArn}/proof/*`]);

    this.functions = { profileBootstrap, users, donations, shelterRequests, matcher, reservations, deliveries, proof };
  }
}
