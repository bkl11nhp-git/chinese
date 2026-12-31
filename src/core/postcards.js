// Theo thứ tự tranh L01–L30. Câu gốc lấy từ phần bài khóa của từng bài.
export const postcards = [
  ['你好！', 'Nǐ hǎo!', 'Xin chào!', '你', 'Bạn', 'Tôi', 'Anh ấy'],
  ['你忙吗？', 'Nǐ máng ma?', 'Bạn có bận không?', '忙', 'Bận', 'Mệt', 'Đói'],
  ['你学英语吗？', 'Nǐ xué Yīngyǔ ma?', 'Bạn có học tiếng Anh không?', '学', 'Học', 'Nói', 'Viết'],
  ['今天星期几？', 'Jīntiān xīngqī jǐ?', 'Hôm nay là thứ mấy?', '今天', 'Hôm nay', 'Hôm qua', 'Ngày mai'],
  ['王老师，您好！', 'Wáng lǎoshī, nín hǎo!', 'Em chào thầy Vương!', '老师', 'Giáo viên', 'Học sinh', 'Bác sĩ'],
  ['你是哪国人？', 'Nǐ shì nǎ guó rén?', 'Bạn là người nước nào?', '国', 'Nước, quốc gia', 'Thành phố', 'Trường học'],
  ['你吃什么？', 'Nǐ chī shénme?', 'Bạn ăn gì?', '吃', 'Ăn', 'Uống', 'Mua'],
  ['橘子怎么卖？', 'Júzi zěnme mài?', 'Quýt bán thế nào?', '橘子', 'Quýt', 'Táo', 'Lê'],
  ['我换人民币。', 'Wǒ huàn rénmínbì.', 'Tôi đổi sang nhân dân tệ.', '换', 'Đổi', 'Mượn', 'Đếm'],
  ['是。你找谁？', 'Shì. Nǐ zhǎo shéi?', 'Đúng rồi. Bạn tìm ai?', '找', 'Tìm', 'Gọi điện', 'Đợi'],
  ['你是留学生吗？', 'Nǐ shì liúxuéshēng ma?', 'Bạn là du học sinh à?', '留学生', 'Du học sinh', 'Giảng viên', 'Hướng dẫn viên'],
  ['你在哪儿学习汉语？', 'Nǐ zài nǎr xuéxí Hànyǔ?', 'Bạn học tiếng Trung ở đâu?', '哪儿', 'Ở đâu', 'Khi nào', 'Tại sao'],
  ['这是一些药。', 'Zhè shì yìxiē yào.', 'Đây là một ít thuốc.', '药', 'Thuốc', 'Trà', 'Kẹo'],
  ['王老师，好久不见了。', 'Wáng lǎoshī, hǎojiǔ bú jiàn le.', 'Thầy Vương, lâu rồi không gặp.', '好久', 'Rất lâu', 'Vừa mới', 'Ngày trước'],
  ['你家有几口人？', 'Nǐ jiā yǒu jǐ kǒu rén?', 'Nhà bạn có mấy người?', '家', 'Gia đình', 'Lớp học', 'Công ty'],
  ['你的宿舍安静吗？', 'Nǐ de sùshè ānjìng ma?', 'Ký túc xá của bạn có yên tĩnh không?', '安静', 'Yên tĩnh', 'Rộng rãi', 'Sạch sẽ'],
  ['你是不是在听音乐呢？', 'Nǐ shì bu shì zài tīng yīnyuè ne?', 'Có phải bạn đang nghe nhạc không?', '音乐', 'Âm nhạc', 'Tin tức', 'Câu chuyện'],
  ['你去上海旅行吗？', 'Nǐ qù Shànghǎi lǚxíng ma?', 'Bạn đi Thượng Hải du lịch à?', '旅行', 'Du lịch', 'Công tác', 'Du học'],
  ['你再试试这一件。', 'Nǐ zài shìshi zhè yí jiàn.', 'Bạn thử thêm cái này xem.', '试试', 'Thử xem', 'Nhìn xem', 'Hỏi thử'],
  ['我二十一岁。', 'Wǒ èrshíyī suì.', 'Tôi 21 tuổi.', '岁', 'Tuổi', 'Tháng', 'Ngày'],
  ['明天什么时候出发？', 'Míngtiān shénme shíhou chūfā?', 'Ngày mai lúc nào xuất phát?', '出发', 'Khởi hành', 'Trở về', 'Đến nơi'],
  ['我的爱好是看京剧。', 'Wǒ de àihào shì kàn Jīngjù.', 'Sở thích của tôi là xem kinh kịch.', '爱好', 'Sở thích', 'Ước mơ', 'Công việc'],
  ['离这儿远吗？', 'Lí zhèr yuǎn ma?', 'Có xa đây không?', '远', 'Xa', 'Gần', 'Cao'],
  ['你会打太极拳吗？', 'Nǐ huì dǎ tàijíquán ma?', 'Bạn biết tập Thái Cực Quyền không?', '会', 'Biết cách', 'Thích', 'Muốn'],
  ['我喜欢跑步、打篮球。', 'Wǒ xǐhuan pǎobù, dǎ lánqiú.', 'Tôi thích chạy bộ và chơi bóng rổ.', '跑步', 'Chạy bộ', 'Đi bộ', 'Bơi lội'],
  ['她什么时候能回来？', 'Tā shénme shíhou néng huílai?', 'Khi nào cô ấy có thể về?', '回来', 'Quay về', 'Ra ngoài', 'Lên đường'],
  ['你怎么了？', 'Nǐ zěnme le?', 'Bạn sao thế?', '怎么了', 'Sao thế', 'Đi đâu', 'Mấy giờ'],
  ['房租多少钱？', 'Fángzū duōshao qián?', 'Tiền thuê nhà là bao nhiêu?', '房租', 'Tiền thuê nhà', 'Tiền điện', 'Tiền vé'],
  ['你今天考得怎么样？', 'Nǐ jīntiān kǎo de zěnmeyàng?', 'Hôm nay bạn thi thế nào?', '考', 'Thi', 'Ôn tập', 'Dạy'],
  ['每天练多长时间？', 'Měitiān liàn duō cháng shíjiān?', 'Mỗi ngày luyện tập bao lâu?', '每天', 'Mỗi ngày', 'Mỗi tuần', 'Mỗi tháng'],
].map(([zh, py, vi, word, answer, ...others], index) => ({
  id: 'L' + String(index + 1).padStart(2, '0'), zh, py, vi, word, answer, others,
}));

export function dailyPostcard(day) {
  // Đếm ngày lịch địa phương, không phụ thuộc độ dài ngày khi đổi giờ.
  const n = Date.parse(day + 'T00:00:00Z') / 86400000;
  const card = postcards[((n % postcards.length) + postcards.length) % postcards.length];
  const choices = [...card.others];
  choices.splice(Math.abs(n + Math.floor(n / 4)) % 3, 0, card.answer);
  return { ...card, choices };
}
