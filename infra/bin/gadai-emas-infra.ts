#!/usr/bin/env node
import * as cdk from 'aws-cdk-lib';
import { GadaiEmasStack } from '../lib/gadai-emas-stack';

const app = new cdk.App();

new GadaiEmasStack(app, 'GadaiEmasStack', {
  env: {
    account: process.env.CDK_DEFAULT_ACCOUNT,
    region: process.env.CDK_DEFAULT_REGION || 'ap-southeast-1',
  },
  description: 'Gadai Emas MVP - VPC, RDS PostgreSQL, S3 Media Bucket, and ECS Fargate Services',
});
