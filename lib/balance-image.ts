import { money, playerStats, rate, today, type League } from './model';

export async function downloadBalanceImage(league: League) {
  const players = league.players.filter(player => !player.archived).sort((a,b) => a.name.localeCompare(b.name,'he'));
  const date = today();
  const canvas = document.createElement('canvas');
  const width = 1080;
  const columns = players.length > 18 ? 2 : 1;
  const rows = Math.ceil(players.length / columns);
  const rowHeight = 55;
  const height = 296 + rows * rowHeight;
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('לא ניתן ליצור תמונה במכשיר הזה');

  const text = (value: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign, bold = false, maxWidth?: number) => {
    ctx.font = (bold ? '700 ' : '') + size + 'px Arial, sans-serif';
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.direction = 'rtl';
    ctx.fillStyle = color;
    if (maxWidth && ctx.measureText(value).width > maxWidth) {
      const chars = Array.from(value);
      while (chars.length && ctx.measureText(chars.join('')+'…').width > maxWidth) chars.pop();
      value = chars.join('')+'…';
    }
    ctx.fillText(value,x,y);
  };

  ctx.fillStyle = '#f4f7fa';
  ctx.fillRect(0,0,width,height);
  ctx.fillStyle = '#101d30';
  ctx.fillRect(0,0,width,150);
  text('כדורגל ברביעי',width-46,42,24,'#9af2c8','right',true);
  text('יתרות שחקנים',width-46,99,51,'#ffffff','right',true);
  const dateLabel = new Intl.DateTimeFormat('he-IL',{dateStyle:'long',timeZone:'UTC'}).format(new Date(date+'T12:00:00Z'));
  text(dateLabel,46,99,26,'#d4e0ec','left');
  text('אדום: יתרה שלילית   ·   כתום: יתרה נמוכה מ־'+rate+' ₪',width-46,182,25,'#334760','right');
  text('טעינת כרטיסייה: '+money(200),46,height-24,21,'#526278','left');

  const margin = 40;
  const gap = 24;
  const columnWidth = (width-2*margin-(columns-1)*gap)/columns;
  for (let column=0; column<columns; column++) {
    const right = width-margin-column*(columnWidth+gap);
    ctx.fillStyle = '#e6edf4';
    ctx.fillRect(right-columnWidth,205,columnWidth,36);
    text('שחקן',right-15,224,21,'#42566d','right',true);
    text('יתרה',right-columnWidth+15,224,21,'#42566d','left',true);
  }
  players.forEach((player,index)=>{
    const column = Math.floor(index/rows);
    const row = index%rows;
    const right = width-margin-column*(columnWidth+gap);
    const left = right-columnWidth;
    const y = 241+row*rowHeight;
    const balance = playerStats(league,player.id).balance;
    ctx.fillStyle = row%2 ? '#edf3f7' : '#ffffff';
    ctx.fillRect(left,y,columnWidth,rowHeight-1);
    text(player.name,right-15,y+rowHeight/2,27,'#172438','right',true,columnWidth-165);
    const foreground = balance<0 ? '#a72637' : balance<rate ? '#8a4308' : '#08664d';
    ctx.fillStyle = balance<0 ? '#fce8eb' : balance<rate ? '#ffebcf' : '#e2f5ec';
    ctx.fillRect(left+9,y+8,130,rowHeight-17);
    text(money(balance),left+74,y+rowHeight/2,25,foreground,'center',true,121);
  });

  const image = await new Promise<Blob>((resolve,reject)=>{
    canvas.toBlob(blob=>blob ? resolve(blob) : reject(new Error('יצירת התמונה נכשלה')),'image/png');
  });
  const url = URL.createObjectURL(image);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'football-balances-'+date+'.png';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}
