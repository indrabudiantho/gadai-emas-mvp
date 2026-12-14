import * as path from 'path';
import * as cdk from 'aws-cdk-lib';
import { Construct } from 'constructs';
import * as ec2 from 'aws-cdk-lib/aws-ec2';
import * as rds from 'aws-cdk-lib/aws-rds';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as ecs from 'aws-cdk-lib/aws-ecs';
import * as ecsPatterns from 'aws-cdk-lib/aws-ecs-patterns';
import * as secretsmanager from 'aws-cdk-lib/aws-secretsmanager';

export class GadaiEmasStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props?: cdk.StackProps) {
    super(scope, id, props);

    // 1. VPC with public + private isolated subnets (cost-conscious 1 NAT gateway for MVP)
    const vpc = new ec2.Vpc(this, 'GadaiEmasVpc', {
      maxAzs: 2,
      natGateways: 1,
      subnetConfiguration: [
        { name: 'Public', subnetType: ec2.SubnetType.PUBLIC, cidrMask: 24 },
        { name: 'PrivateApp', subnetType: ec2.SubnetType.PRIVATE_WITH_EGRESS, cidrMask: 24 },
        { name: 'PrivateDb', subnetType: ec2.SubnetType.PRIVATE_ISOLATED, cidrMask: 24 },
      ],
    });

    // 2. Private Encrypted S3 Bucket for KTP & Gold Collateral Photos
    const mediaBucket = new s3.Bucket(this, 'GadaiEmasMediaBucket', {
      encryption: s3.BucketEncryption.S3_MANAGED,
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      enforceSSL: true,
      versioned: true,
      removalPolicy: cdk.RemovalPolicy.RETAIN,
      cors: [
        {
          allowedMethods: [s3.HttpMethods.GET, s3.HttpMethods.PUT, s3.HttpMethods.POST],
          allowedOrigins: ['*'],
          allowedHeaders: ['*'],
        },
      ],
    });

    // 3. Amazon RDS PostgreSQL 16 in Private Isolated Subnets
    const dbCredentials = rds.Credentials.fromGeneratedSecret('gadai_admin', {
      secretName: 'gadai-emas/db-credentials',
    });

    const database = new rds.DatabaseInstance(this, 'GadaiEmasPostgres', {
      engine: rds.DatabaseInstanceEngine.postgres({
        version: rds.PostgresEngineVersion.VER_16,
      }),
      instanceType: ec2.InstanceType.of(ec2.InstanceClass.T4G, ec2.InstanceSize.MICRO),
      vpc,
      vpcSubnets: { subnetType: ec2.SubnetType.PRIVATE_ISOLATED },
      credentials: dbCredentials,
      databaseName: 'gadai_emas',
      allocatedStorage: 20,
      maxAllocatedStorage: 100,
      multiAz: false, // Enable true for production HA
      backupRetention: cdk.Duration.days(7),
      deletionProtection: false,
      removalPolicy: cdk.RemovalPolicy.SNAPSHOT,
    });

    // JWT Secrets managed in AWS Secrets Manager
    const jwtSecret = new secretsmanager.Secret(this, 'GadaiEmasJwtSecret', {
      secretName: 'gadai-emas/jwt-secrets',
      generateSecretString: {
        secretStringTemplate: JSON.stringify({}),
        generateStringKey: 'accessSecret',
        passwordLength: 48,
        excludePunctuation: true,
      },
    });

    // 4. ECS Fargate Cluster
    const cluster = new ecs.Cluster(this, 'GadaiEmasCluster', {
      vpc,
      containerInsightsV2: ecs.ContainerInsights.ENABLED,
    });

    // 5. Backend API Fargate Service
    const apiService = new ecsPatterns.ApplicationLoadBalancedFargateService(this, 'ApiService', {
      cluster,
      cpu: 512,
      memoryLimitMiB: 1024,
      desiredCount: 1,
      publicLoadBalancer: true,
      taskImageOptions: {
        image: ecs.ContainerImage.fromAsset(path.join(__dirname, '../../apps/api')),
        containerPort: 4000,
        environment: {
          NODE_ENV: 'production',
          PORT: '4000',
          DB_HOST: database.dbInstanceEndpointAddress,
          DB_PORT: database.dbInstanceEndpointPort,
          DB_NAME: 'gadai_emas',
          DB_USER: 'gadai_admin',
          S3_REGION: this.region,
          S3_BUCKET: mediaBucket.bucketName,
          S3_FORCE_PATH_STYLE: 'false',
        },
        secrets: {
          JWT_ACCESS_SECRET: ecs.Secret.fromSecretsManager(jwtSecret, 'accessSecret'),
          JWT_REFRESH_SECRET: ecs.Secret.fromSecretsManager(jwtSecret, 'accessSecret'),
          DB_PASSWORD: ecs.Secret.fromSecretsManager(database.secret!, 'password'),
        },
      },
    });

    apiService.targetGroup.configureHealthCheck({
      path: '/api/health',
      healthyHttpCodes: '200',
      interval: cdk.Duration.seconds(30),
    });

    database.connections.allowDefaultPortFrom(apiService.service, 'Allow ECS API to RDS Postgres');
    mediaBucket.grantReadWrite(apiService.taskDefinition.taskRole);

    // 6. Frontend Web Fargate Service
    const webService = new ecsPatterns.ApplicationLoadBalancedFargateService(this, 'WebService', {
      cluster,
      cpu: 512,
      memoryLimitMiB: 1024,
      desiredCount: 1,
      publicLoadBalancer: true,
      taskImageOptions: {
        image: ecs.ContainerImage.fromAsset(path.join(__dirname, '../../apps/web'), {
          buildArgs: {
            NEXT_PUBLIC_API_URL: `http://${apiService.loadBalancer.loadBalancerDnsName}/api`,
          },
        }),
        containerPort: 3000,
        environment: {
          NODE_ENV: 'production',
          NEXT_PUBLIC_API_URL: `http://${apiService.loadBalancer.loadBalancerDnsName}/api`,
        },
      },
    });

    // Stack Outputs
    new cdk.CfnOutput(this, 'WebUrl', {
      value: `http://${webService.loadBalancer.loadBalancerDnsName}`,
      description: 'URL Aplikasi Back-Office Gadai Emas',
    });

    new cdk.CfnOutput(this, 'ApiUrl', {
      value: `http://${apiService.loadBalancer.loadBalancerDnsName}/api/health`,
      description: 'Healthcheck URL API Gadai Emas',
    });

    new cdk.CfnOutput(this, 'MediaBucketName', {
      value: mediaBucket.bucketName,
      description: 'Amazon S3 bucket untuk foto KTP & barang jaminan',
    });

    new cdk.CfnOutput(this, 'RdsEndpoint', {
      value: database.dbInstanceEndpointAddress,
      description: 'Endpoint Amazon RDS PostgreSQL',
    });
  }
}
