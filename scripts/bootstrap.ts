import { execSync } from 'child_process';

console.log('🚀 Bootstrapping Fokuslah! Monorepo...');
try {
  execSync('pnpm install', { stdio: 'inherit' });
  execSync('turbo run build', { stdio: 'inherit' });
  console.log('✅ Bootstrap completed successfully!');
} catch (error) {
  console.error('Bootstrap failed:', error);
  process.exit(1);
}
