import { RemovalPolicy } from 'aws-cdk-lib';
import { AttributeType, BillingMode, ProjectionType, Table, TableClass } from 'aws-cdk-lib/aws-dynamodb';
import { Construct } from 'constructs';
import { UshmaEnvironment } from './environment';
import { resourceName } from './resource-names';

export interface DomainTables {
  readonly users: Table;
  readonly donations: Table;
  readonly inventory: Table;
  readonly shelterRequests: Table;
  readonly reservations: Table;
  readonly deliveries: Table;
  readonly idempotency: Table;
}

export class DomainTablesConstruct extends Construct {
  public readonly tables: DomainTables;

  constructor(scope: Construct, id: string, environment: UshmaEnvironment) {
    super(scope, id);
    const create = (name: string): Table => new Table(this, `${name}Table`, {
      tableName: resourceName(environment.stage, name.toLowerCase()),
      partitionKey: { name: 'PK', type: AttributeType.STRING },
      sortKey: { name: 'SK', type: AttributeType.STRING },
      billingMode: BillingMode.PAY_PER_REQUEST,
      tableClass: TableClass.STANDARD,
      pointInTimeRecoverySpecification: { pointInTimeRecoveryEnabled: environment.enablePointInTimeRecovery },
      deletionProtection: true,
      removalPolicy: RemovalPolicy.RETAIN,
    });
    const addIndex = (table: Table, name: string, partition: string, sort: string): void => {
      table.addGlobalSecondaryIndex({
        indexName: name,
        partitionKey: { name: partition, type: AttributeType.STRING },
        sortKey: { name: sort, type: AttributeType.STRING },
        projectionType: ProjectionType.ALL,
      });
    };

    const users = create('Users');
    addIndex(users, 'GSI1', 'GSI1PK', 'GSI1SK');

    const donations = create('Donations');
    addIndex(donations, 'GSI1', 'GSI1PK', 'GSI1SK');
    addIndex(donations, 'GSI2', 'GSI2PK', 'GSI2SK');

    const inventory = create('Inventory');
    addIndex(inventory, 'GSI1', 'GSI1PK', 'GSI1SK');
    addIndex(inventory, 'GSI2', 'GSI2PK', 'GSI2SK');

    const shelterRequests = create('ShelterRequests');
    addIndex(shelterRequests, 'GSI1', 'GSI1PK', 'GSI1SK');
    addIndex(shelterRequests, 'GSI2', 'GSI2PK', 'GSI2SK');

    const reservations = create('Reservations');
    addIndex(reservations, 'GSI1', 'GSI1PK', 'GSI1SK');
    addIndex(reservations, 'GSI2', 'GSI2PK', 'GSI2SK');
    addIndex(reservations, 'GSI3', 'GSI3PK', 'GSI3SK');

    const deliveries = create('Deliveries');
    addIndex(deliveries, 'GSI1', 'GSI1PK', 'GSI1SK');
    addIndex(deliveries, 'GSI2', 'GSI2PK', 'GSI2SK');
    addIndex(deliveries, 'GSI3', 'GSI3PK', 'GSI3SK');

    const idempotency = create('Idempotency');
    this.tables = { users, donations, inventory, shelterRequests, reservations, deliveries, idempotency };
  }
}
