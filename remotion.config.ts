import { Config } from "@remotion/cli/config";

Config.setEntryPoint("video/src/index.ts");
Config.setPublicDir("content");
Config.setVideoImageFormat("jpeg");
Config.setOverwriteOutput(true);
