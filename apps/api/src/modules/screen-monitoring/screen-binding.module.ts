import { Module } from '@nestjs/common';
import { ScreenBinding } from './screen-binding';

@Module({ providers: [ScreenBinding], exports: [ScreenBinding] })
export class ScreenBindingModule {}
