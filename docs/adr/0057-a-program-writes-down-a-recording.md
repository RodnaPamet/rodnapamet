# 0057. A program writes down what is said in a recording

- **Date:** 1 January 2027
- **Decided by:** session, step 5.6
- **Status:** accepted

## Situation

Writing down an hour of talk takes a person who types well four to six hours. Most recordings would therefore stay
without a text, and then nobody who hears badly gets anything from them, and nobody finds a name in them. [ADR
0055](0055-what-is-said-in-a-recording.md) lets a contributor type or bring a text. The roadmap also asks for a
text that a program makes.

What grandparents tell is private until its contributor sends it, and some of it stays private. Their voice alone
says who they are.

## Decision

- **The program runs on our own worker,** behind the same lock as the programs that open files of members: it
  cannot reach the network and sees nothing but the one file. No recording goes to another company.
- **The model is Parakeet TDT 0.6B v3** of NVIDIA, made smaller for processors without a graphics card, and the
  program that runs it is sherpa-onnx. Silero VAD says first where somebody speaks. All three may be used by
  anybody, also by a company; [provenance.md](../provenance.md) names them and their licences.
- **The contributor asks for it,** with a button above the empty field for the text. Nothing listens to a recording
  of which nobody has asked that, and the page says that the recording is sent to nobody.
- **It writes over nothing.** If there is a text already, the button is not there. Whatever somebody types while
  the program is at work is kept first, and then nothing has to be written.
- **It listens to ten minutes, writes them down, and goes on.** The page shows how far it is. If the worker stops,
  the next one goes on where the text ends. A part ends where nobody speaks, so that no word is cut in two.
- **The contributor can stop it, and sending stops it as well.** What is there by then stays.
- **It listens to the copy for visitors.** What the contributor has muted before is not in that, so it does not
  come into the text.
- **A ЕГН never comes into the database,** as with the texts of books.
- **The text belongs to the contributor like one that they have typed.** They correct it before they send it, and
  our team reads it before the recording is published.
- **Visitors are told that a program has written it,** until a person has checked it. Then the page names no
  program any more.
- **Only one recording at a time.** The program needs a gigabyte of memory. One hand of the worker takes such
  tasks, and the others go on with photographs and books.
- **The image of the worker holds the program and the model.** Both are fetched from a fixed version while the
  image is built, and a file with another checksum is refused. Every trial of the image lets them listen to three
  seconds of a made-up voice.

## What we measured

On 1 January 2027, with two threads of a server processor and 42 sentences that Bulgarians read aloud for the
collection [FLEURS](https://huggingface.co/datasets/google/fleurs) (test set, 478 seconds, 851 words). Of a hundred
words, so many have to be changed, put in or taken out:

| Model                        | Sentences | Wrong words | Time for a minute of sound | Memory       |
| ---------------------------- | --------- | ----------- | -------------------------- | ------------ |
| Parakeet TDT 0.6B v3, int8   | all 42    | 15.2        | 4 seconds                  | 1.0 GB       |
| Parakeet TDT 0.6B v3, int8   | first 9   | 16.5        | 4 seconds                  | 1.0 GB       |
| Whisper large v3 turbo, q5_0 | first 9   | 27.1        | about 5 minutes            | not measured |

Whisper only got the first nine, with 170 words, because it was so slow. NVIDIA itself gives [12.6 for
Bulgarian](https://huggingface.co/nvidia/parakeet-tdt-0.6b-v3) on the whole test set, with the large model.

Whoever takes another version measures again with the same 42 sentences, and writes the numbers here.

## Rejected

- **A service that writes down speech**, such as those of the large clouds: each recording would leave our servers,
  and each hour would cost money.
- **Writing down every recording by itself.** Somebody may not want a text of what their grandmother says, and we
  would spend hours of a processor on drafts that nobody sends.
- **Letting the program name who speaks.** It cannot know that, and a wrong name does harm.
- **Publishing the text without a person who has read it.** It can hold names of living people, and words that
  nobody has said.
- **A test that refuses a worse model, as for the texts of books.** Such a test needs voices of real people in this
  public repository.

## Consequences

- An hour of talk is written down in about four minutes, if nothing else waits for the worker.
- Old people who speak a dialect, far from the telephone, will be understood worse than somebody who reads a
  sentence aloud. We learn how much worse from the first real interviews.
- The model chooses the language itself. A few unclear words can come out in Latin letters or in another language.
- Where the program cannot finish ten minutes in time, they stay without a text, and it goes on behind them. The
  contributor sees the gap in the times.
- The image of the worker grows by 700 MB. Its server needs 4 GB of memory.
- A server without the program says so in the setting `SPEECH_PROGRAM`, and then nobody sees the button.
