/*
 * League rosters, copied from the league's Hot Read page (Stats → Teams), Dec 2026.
 * Pick a team on the Teams screen and its players fill in. Add jersey numbers for
 * whoever is playing tonight; the app remembers them for next time.
 *
 * Format: "Full Name" or "Full Name/Nickname/Other spelling" (extra spellings help voice).
 * nums: jersey numbers already known (from a stat sheet).
 * aliases: other words you might say for the team.
 */
window.HOOPS_LEAGUE = {
  name: 'Carolina Muslim Basketball League',
  updated: '2026-12-07',
  teams: [
    { name: '303 Elite', players: ['Alex Clinkscales', 'Rasib Khan', 'Rehan Nasir', 'Tyrone Daly', 'Hasan Khan', 'Adam Adan', 'Ridwan Abukar', 'Youseph Sabek/Yusuf', 'Asaad Ansari', 'Mohamed Ali'] },
    { name: '5 Pillar Hitters', aliases: 'pillar, five pillar', players: ['Brandon Moore', 'Omar Khanani', 'Tony Oates', 'Nazmi Albadawi', 'Jameel Ahmed/Jamil', 'Imran Syed', 'Dominque Sutton/Dominique', 'Ahmed Abdel-Hady', 'Hytham Bajes/Haitham', 'Ahmd Azab/Ahmed', 'Aqueel Ahmed/Aqeel'] },
    { name: '919 Elite', aliases: 'nine one nine', players: ['Xavier Fennell', 'Amr Mansour/Amir', 'Kareem Triaki/Karim', 'DJ Ward', 'Abe Omar', 'Adam Omar', 'Raffay Rashed', 'Saed Alqadi/Saeed', 'Ayman Zendah'] },
    { name: 'All Da Smoke', aliases: 'smoke', players: ['Ibraheem Essader/Ibrahim', 'Quintin Bethea/Quentin', 'Isaiah Granger', 'Marque Maultsby/Mark', 'Sameer Qureshi/Samir', 'Wilson Fowler', 'Zain Malik/Zane', 'Mohammed Choukri/Mohamed/Muhammad'],
      nums: { 'Ibraheem Essader': '1', 'Mohammed Choukri': '2', 'Zain Malik': '3', 'Isaiah Granger': '4', 'Wilson Fowler': '7', 'Quintin Bethea': '9' } },
    { name: "Ball Don't Lie", aliases: 'ball dont lie', players: ['Keysheen Hinton', 'Anthony Perry', 'Ahmad Abdullah/Ahmed', 'Tarek Behairy/Tariq', 'Duke Hines', 'Ebrahim Meky/Ibrahim', 'Devon Williams', 'Curtis Burston', 'Sammy Triesh', 'Imad Ahmad'] },
    { name: 'DYOR', aliases: 'd y o r', players: ['Raymond Xu', 'Adam Omar', 'Terry Henderson', 'Saleh Barakat', 'Walid Nazari/Waleed', 'Basem Barakat/Bassem', 'Adnan Haque', 'Muneeb Mustafa', "D'ontray Johnson/Dontray", 'Sol Nazari', 'Ayemen Khan/Ayman', 'Omari Watkins', 'Yousef Abu-Salha/Yusuf'] },
    { name: 'HDE', aliases: 'h d e', players: ['Arin Allen/Aaron', 'Chance Keyes', 'Yousif Saleh/Yusuf', 'River Bahawdory', 'Rayan Chaudhry/Ryan', 'Sulayman Samba/Suleiman', 'Eslam Mourcy/Islam', 'Bilal Khurram', 'Abdur-Rahman Waajid/Abdurrahman', 'Aamir Razak/Amir', 'Abdullah Lodhi', 'Bakri Abushouk', 'Fares Alqudwah/Faris', 'Jayquan Bush'],
      nums: { 'Chance Keyes': '1', 'Fares Alqudwah': '3', 'Arin Allen': '4', 'River Bahawdory': '5', 'Rayan Chaudhry': '6', 'Aamir Razak': '10', 'Eslam Mourcy': '13', 'Bakri Abushouk': '40' } },
    { name: 'HOAA', aliases: 'h o a a', players: ['Isaiah Robertson', 'Anas Hasan', 'Anthony Barnes Jr', 'Elyas Umar/Elias', 'Anthony Harper', 'Amir Harding', 'AbdurRahman Glover/Abdurrahman', 'Thaji Torres', 'Tallal Khan/Talal'] },
    { name: 'Jummah Jumpers', aliases: 'jumpers', players: ['Donovan Brickus', 'Chris Johnson', 'Mohamed Khalid/Mohammed/Muhammad', 'Amine Aboualkacim/Amin', 'Anthony Davis', 'Tarek Haggy/Tariq', 'Tarig Khalid/Tariq', 'Abdul Muqtadir Khadri'] },
    { name: 'Llahi Deen', aliases: 'deen', players: ['Ajani Ackles', 'Robert Lucas', 'Devin Scarborough', 'Hanefe Davis/Hanif', 'Gora Niang', 'Rashad Oyowemi', 'Arif Khan', 'Mohamed Eyow/Mohammed', 'Hamza Abualhawa', 'Mohammad Alqadi/Mohammed'] },
    { name: 'OakCity Legends', aliases: 'oak city, legends', players: ['Omar Jabbi', 'Jawan Grissett', 'Benjamin Grant/Ben', 'Waleed Asad/Walid', 'Ali Jaffry/Jafri', 'Curtis Burston', 'Huthifah Abdeljawad/Hudhaifa', 'Mahmood Ahmed/Mahmoud', 'Yussef Guerrab/Yusuf'] },
    { name: 'Young Kings', aliases: 'kings', players: ['Rohail Siddiqui', 'Rayaan Bashir/Rayan', 'Benjamin Keys/Ben', 'Ali Hussain', 'Kirill Savvun', 'Omar Farawi', 'Haris Ahmad/Harris', 'Syed Azeem', 'Ramiz Khan', 'Maaz Kazmi', 'Zan Akbar', 'Zeshawn Khan/Zeeshan'] },
  ],
};
