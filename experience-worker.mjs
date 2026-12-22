import {mkdirSync} from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';

// Existing Windows user variables may be newer than the parent process environment.
if (process.platform === 'win32' && process.env.EXPERIENCE_SKIP_WINDOWS_USER_ENV !== '1') {
  const names = ['AGNES_API_KEY','AGNES_BASE_URL','AGNES_TEXT_MODEL','AGNES_IMAGE_MODEL','AGNES_VIDEO_MODEL',
    'ARK_API_KEY','ARK_BASE_URL','ARK_IMAGE_MODEL','DASHSCOPE_API_KEY','DASHSCOPE_BASE_URL',
    'DASHSCOPE_IMAGE_MODEL','EMBEDDING_MODEL','IMAGE_PROVIDER','IMAGE_SIZE','FFMPEG_PATH','FFMPEG_PATH'];
  try {
    const command = `$names=@(${names.map(n=>`'${n}'`).join(',')});$values=@{};foreach($n in $names){$v=[Environment]::GetEnvironmentVariable($n,'User');if($v){$values[$n]=$v}};ConvertTo-Json -InputObject $values -Compress`;
    const values = JSON.parse(execFileSync('powershell.exe', ['-NoProfile','-NonInteractive','-Command',command],
      {encoding:'utf8',windowsHide:true,timeout:7000,stdio:['ignore','pipe','ignore']}));
    for (const name of names) if (!process.env[name] && values[name]) process.env[name] = values[name];
  } catch { /* Process and project configuration remain available. */ }
}

const kind = process.argv[2];
mkdirSync(process.env.EXPERIENCE_DATA_DIR, {recursive:true});
let server;
if (kind === 'video') {
  process.env.STUDIO_DATA_DIR = process.env.EXPERIENCE_DATA_DIR;
  const module = await import('./experience-server/video.mjs');
  server = module.createServer();
} else if (kind === 'diy') {
  process.env.EXPERIENCE_DIY_GENERATED = path.join(process.env.EXPERIENCE_DATA_DIR, 'generated-lineart');
  const module = await import('./experience-server/diy.mjs');
  server = module.createServer();
} else throw Error('未知体验服务');
server.listen(0, '127.0.0.1', () => process.send?.({port:server.address().port}));
process.on('disconnect', () => server.close(() => process.exit(0)));
