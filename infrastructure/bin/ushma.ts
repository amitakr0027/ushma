#!/usr/bin/env node
import { App } from 'aws-cdk-lib';
import { UshmaStack } from '../lib/ushma-stack';
import { loadEnvironment } from '../lib/environment';

const app = new App();
const environment = loadEnvironment(process.env);

new UshmaStack(app, environment.stackName, {
  env: {
    account: process.env.CDK_DEFAULT_ACCOUNT,
    region: environment.region,
  },
  environment,
});
