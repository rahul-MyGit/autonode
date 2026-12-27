/** @type {import('next').NextConfig} */
const nextConfig = {
    logging: { incomingRequests: { ignore: [/^\/f\//] } }
};

export default nextConfig;
