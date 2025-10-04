import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import {
  BedrockAgentClient,
  StartIngestionJobCommand,
} from "@aws-sdk/client-bedrock-agent";
import {
  BedrockAgentRuntimeClient,
  RetrieveAndGenerateCommand,
} from "@aws-sdk/client-bedrock-agent-runtime";

const region = process.env.AWS_REGION || "us-east-1";

export const s3 = new S3Client({ region });
export const bedrockAgent = new BedrockAgentClient({ region });
export const bedrockRuntime = new BedrockAgentRuntimeClient({ region });

export {
  PutObjectCommand,
  StartIngestionJobCommand,
  RetrieveAndGenerateCommand,
};
