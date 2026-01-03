/** @type {import('next').NextConfig} */
const nextConfig = {
  webpack: (config, { isServer }) => {
    // Handle WASM files for voy-search
    config.experiments = {
      ...config.experiments,
      asyncWebAssembly: true,
    };

    // Ignore .node binary files
    config.module.rules.push({
      test: /\.node$/,
      use: 'ignore-loader',
    });

    // Handle node modules that need special treatment
    if (!isServer) {
      config.resolve.fallback = {
        ...config.resolve.fallback,
        fs: false,
        path: false,
        crypto: false,
        canvas: false,
      };
      
      // Ignore onnxruntime-node on client side
      config.resolve.alias = {
        ...config.resolve.alias,
        'onnxruntime-node': false,
      };
    }

    return config;
  },
  // Transpile the transformers library
  transpilePackages: ["@xenova/transformers"],
  // Externalize onnxruntime-node and pdfjs-dist for server builds
  serverExternalPackages: ["onnxruntime-node", "sharp", "pdfjs-dist"],
  // Add empty Turbopack config to silence the error
  turbopack: {},
};

module.exports = nextConfig;
