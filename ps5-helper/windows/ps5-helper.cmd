@echo off
rem Runs the PS5 helper's commands, e.g.:
rem   ps5-helper enroll --code ABCD-1234 --ip 192.168.1.50
rem   ps5-helper pair --station ps5-1
rem   ps5-helper status
node "%~dp0..\src\cli.ts" %*
