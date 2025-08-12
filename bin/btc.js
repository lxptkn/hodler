#!/usr/bin/env node
import { Command } from 'commander';
import chalk from 'chalk';

const program = new Command();

program
  .name('btc')
  .description('Bitcoin CLI tool')
  .version('0.1.0');

program
  .command('hello')
  .description('Sanity check command')
  .action(() => {
    console.log(chalk.green('BTC CLI is set up.'));
  });

program.parseAsync(process.argv);


